"""Genera src/data/horarios-2023.json a partir de los PDF de horarios FRBA 2023.

Los PDF marcan cada módulo con una letra (n/N/m) bajo una cabecera de días y módulos 0–6.
Leídos como texto, las letras se corren de columna; por eso se usan las coordenadas de cada
carácter (pdfplumber). No traen a qué hora corresponde cada módulo: se guardan día, módulos,
turno y sede, sin horas.

Uso:
  pip install pdfplumber
  python scripts/horarios_2023.py src/data/plan-2023.json src/data/horarios-2023.json \
      "1C/Anual 2023=horarios_sistemas_2023.pdf" "2C 2023=HORARIOS2C2023.pdf"

PDF: https://www.frba.utn.edu.ar/static/horarios_sistemas_2023.pdf
     https://www.frba.utn.edu.ar/static/HORARIOS2C2023.pdf

Solo se asignan a materias del plan 2023 las filas cuyo nombre es el de esa materia (o una
abreviatura evidente). Materias del plan 2008 con otro nombre no se asignan.
"""
import sys, re, json, unicodedata
import pdfplumber

DIAS = ['lu', 'ma', 'mi', 'ju', 'vi', 'sa']
SEDES = {'MEDRANO': 'Medrano', 'CAMPUS': 'Campus', 'VIRTUAL': 'Virtual'}
DIV_RE = re.compile(r'^[A-Za-z]\d{4}$')
COD_RE = re.compile(r'^\d{5,6}$|^\d{2}-\d{4}$')


def lineas(chars, tol=2.6):
    """Agrupa caracteres en líneas por su 'top' (las letras de módulos suelen ir 1 pt más abajo)."""
    cs = sorted(chars, key=lambda c: c['top'])
    res = []
    for c in cs:
        if res and abs(c['top'] - res[-1]['top']) <= tol:
            res[-1]['chars'].append(c)
        else:
            res.append({'top': c['top'], 'chars': [c]})
    for l in res:
        l['chars'].sort(key=lambda c: c['x0'])
    return res


def palabras(chs, gap=2.2):
    ws = []
    for c in chs:
        if c['text'].strip() == '':
            if ws:
                ws[-1]['cerrada'] = True
            continue
        if ws and not ws[-1].get('cerrada') and c['x0'] - ws[-1]['x1'] <= gap:
            ws[-1]['text'] += c['text']
            ws[-1]['x1'] = c['x1']
            ws[-1]['chars'].append(c)
        else:
            ws.append({'text': c['text'], 'x0': c['x0'], 'x1': c['x1'], 'chars': [c]})
    return ws


def arreglar_nota(t):
    """El PDF no trae tildes ni eñes decodificables (salen como U+FFFD)."""
    for mal, bien in (('MA\ufffdANA', 'MAÑANA'), ('S\ufffdbados', 'Sábados'), ('S\ufffdBADOS', 'SÁBADOS')):
        t = t.replace(mal, bien)
    return t.replace('\ufffd', '')


def es_cabecera_modulos(l):
    t = [c['text'] for c in l['chars'] if c['text'].strip()]
    return len(t) >= 42 and all(x in '0123456' for x in t)


def procesar(pdf_path, etiqueta):
    out = []
    pdf = pdfplumber.open(pdf_path)
    for npag, p in enumerate(pdf.pages):
        ls = lineas(p.chars)
        cab = None  # posiciones x de los 42 módulos
        cols = {}   # x de columnas A/C y DIV del encabezado
        titulo = ''
        for l in ls:
            ws = palabras(l['chars'])
            txt = ' '.join(w['text'] for w in ws)
            if es_cabecera_modulos(l):
                xs = [c for c in l['chars'] if c['text'].strip()][:42]
                cab = [((c['x0'] + c['x1']) / 2, DIAS[i // 7], i % 7) for i, c in enumerate(xs)]
                continue
            for w in ws:
                if w['text'] in ('A/C', 'A/CTURNO'):
                    cols['ac'] = w['x0']
            div = next((w for w in ws if DIV_RE.match(w['text'])), None)
            if not div:
                if ws and not div and len(txt) > 6 and 'ASIGNATURA' not in txt.upper() and not es_cabecera_modulos(l):
                    titulo = txt
                continue
            # módulos marcados: letras n/N/m/M que caen bajo la cabecera
            # Solo cuentan letras de palabras formadas únicamente por n/N/m/M: así "MAÑANA" o
            # "SABADOS" de una anotación no se toman como módulos. Las anotaciones se guardan como nota.
            marcas = {}
            x_ini, x_fin = (cab[0][0] - 4, cab[-1][0] + 4) if cab else (0, -1)
            en_grilla = [w for w in ws if cab and x_ini <= (w['x0'] + w['x1']) / 2 <= x_fin]
            letras_mod = [c for w in en_grilla if re.fullmatch(r'[nNmM]+', w['text']) for c in w['chars']]
            nota = ' '.join(w['text'] for w in en_grilla if not re.fullmatch(r'[nNmM]+', w['text']))
            for c in letras_mod:
                if True:
                    cx = (c['x0'] + c['x1']) / 2
                    x, dia, mod = min(cab, key=lambda m: abs(m[0] - cx))
                    if abs(x - cx) <= 4.5:
                        marcas.setdefault(dia, set()).add(mod)
            codigo = next((w['text'] for w in ws if COD_RE.match(w['text']) and w['x0'] < 120), None)
            if codigo and re.fullmatch(r'\d{5}', codigo):
                codigo = '0' + codigo
            antes = [w for w in ws if w['x1'] <= div['x0'] + 0.5]
            ac_x = cols.get('ac', div['x0'] - 60)
            # Nombre: palabras antes de la columna A/C, sin el código ni la marca de nivel ("1º")
            # que van a la izquierda; un número después del nombre es parte de él ("INGLES 1").
            partes = []
            for w in antes:
                if w['x1'] >= ac_x - 1 or COD_RE.match(w['text']):
                    continue
                if not partes and re.match(r'^\d\S?$', w['text']):
                    continue
                partes.append(w['text'])
            nombre = ' '.join(partes)
            medio = [w['text'] for w in antes if w['x0'] >= ac_x - 1]
            medio_txt = ' '.join(medio)
            turno = None
            if re.search(r'Ma.?\b|Ma\W', medio_txt) or 'Mañ' in medio_txt:
                turno = 'mañana'
            elif re.search(r'(^|\s|[AC])N$|(^|\s)N(\s|$)', medio_txt):
                turno = 'noche'
            elif re.search(r'(^|\s|[AC])T$|(^|\s)T(\s|$)', medio_txt):
                turno = 'tarde'
            # Sede: la primera después de la comisión ("CAMPUS Presencial y Virtual" es Campus).
            sede = next((SEDES[w['text'].upper()] for w in ws if w['text'].upper() in SEDES and w['x0'] > div['x1']), None)
            out.append({
                'fuente': etiqueta,
                'pagina': npag + 1,
                'seccion': titulo,
                'asignatura': nombre.strip(),
                'codigo': codigo,
                'div': div['text'].upper(),
                'turno': turno,
                'sede': sede,
                'conModulos': cab is not None,
                'nota': arreglar_nota(nota) or None,
                'dias': {d: sorted(m) for d, m in sorted(marcas.items(), key=lambda kv: DIAS.index(kv[0]))},
                            })
    return out




# Nombre en el PDF (normalizado: mayúsculas, sin tildes; "." = cualquier carácter) → id del plan 2023.
# Comisiones K (Sistemas) y Z (básicas compartidas entre carreras).
EQUIVALENCIAS = [
    (r'LOGICA Y ESTRUCTURAS DISCRETAS', 'led'),
    (r'INGENIER.A Y SOCIEDAD', 'iys'),
    (r'SISTEMAS Y PROCESOS DE NEGOCIO', 'spn'),
    (r'ALGOR Y ESTR DE DATOS', 'aed'),
    (r'ARQ DE COMPUTADORES', 'ac'),
    (r'ANALISIS DE SISTEMAS', 'asi'),
    (r'SINT Y SEM\. DE LOS LENGUAJES', 'ssl'),
    (r'PARADIGMAS DE PROGRAMACION', 'pdp'),
    (r'SISTEMAS OPERATIVOS', 'so'),
    (r'DISE.O DE SISTEMAS', 'dsi'),
    (r'INVESTIGACI.N OPERATIVA', 'io'),
    (r'SIMULACI.N', 'sim'),
    (r'INTELIGENCIA ARTIFICIAL', 'ia'),
    (r'SISTEMAS DE GESTI.N', 'sg'),
    (r'ALGEBRA Y GEOM\.ANALITICA', 'aga'),
    (r'ANALISIS MATEMATICO I', 'am1'),
    (r'ANALISIS MATEMATICO II', 'am2'),
    (r'FISICA I', 'fis1'),
    (r'FISICA II', 'fis2'),
    (r'ECONOMIA', 'eco'),
    (r'LEGISLACION', 'leg'),
    (r'PROBA Y ESTADISTICA', 'pye'),
    (r'INGLES (1|I)', 'ing1'),
    (r'INGLES (2|II)', 'ing2'),
    # Electivas con nombre abreviado o distinto en el PDF
    (r'CIBERSEGURIDAD', 'el-ciberseguridad'),
    (r'CIBERSEGURIDAD INDUSTRIAL', 'el-ciberseguridad-industrial'),
    (r'ARQUITECTURA DE SOFTWARE( CONCURRENTE)?', 'el-arquitecturas-de-software-concurrente'),
    (r'TECNOLOG.AS APLIC\.A SOLUCIONES( DE DATOS)?', 'el-tecnologias-aplicadas-a-soluciones-de-datos'),
    (r'TECNICAS GRAFICAS POR( COMPUTADORA)?', 'el-tecnicas-de-graficos-por-computadora'),
    (r'METODOLOG.A DE LA INVESTIGACI.N CIENT.FICO - TECNOL.GICA', 'el-metodologia-de-investigacion-cientifico-tecnologica'),
]


def normalizar(s):
    s = s.replace('\ufffd', '.')
    s = unicodedata.normalize('NFD', s.upper())
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return re.sub(r'\s+', ' ', s).strip()


def letras(s):
    return re.sub(r'[^A-Z.]', '', s)


def asignar(nombre, electivas):
    n = normalizar(nombre)
    for patron, id_ in EQUIVALENCIAS:
        if re.fullmatch(patron, n):
            return id_
    # Electivas: el nombre del PDF (a veces truncado) coincide con el del plan, o lo contiene.
    k = letras(n)
    if len(k) < 12:
        return None
    cand = []
    for e in electivas:
        ke = letras(normalizar(e['nombre']))
        rx = re.compile(k.replace('.', '[A-Z]'))
        if rx.fullmatch(ke) or rx.match(ke) or re.match(re.escape(ke).replace('\\.', '.'), k):
            cand.append(e['id'])
    return cand[0] if len(cand) == 1 else None


def main():
    plan = json.load(open(sys.argv[1], encoding='utf-8'))
    ids_validos = {m['id'] for m in plan['materias']} | {e['id'] for e in plan['electivas']}
    filas = []
    for arg in sys.argv[3:]:
        et, path = arg.split('=', 1)
        filas += procesar(path, et)
    filas = [f for f in filas if f['div'][0] in 'KZ']
    # Código de asignatura → materia, desde las filas con nombre legible. Sirve para las filas
    # cuyo nombre quedó en otra línea o se pisó con otras columnas.
    por_codigo = {}
    for f in filas:
        id_ = asignar(f['asignatura'], plan['electivas']) if f['asignatura'] else None
        if id_ and f['codigo']:
            por_codigo.setdefault(f['codigo'], set()).add(id_)
    por_codigo = {k: next(iter(v)) for k, v in por_codigo.items() if len(v) == 1}
    por_materia = {}
    sin_asignar = set()
    for f in filas:
        id_ = (asignar(f['asignatura'], plan['electivas']) if f['asignatura'] else None) or por_codigo.get(f['codigo'])
        if not id_:
            sin_asignar.add(f"{normalizar(f['asignatura']) or '(sin nombre)'} [{f['codigo']}]")
            continue
        assert id_ in ids_validos, id_
        por_materia.setdefault(id_, []).append({
            'periodo': f['fuente'],
            'comision': f['div'],
            'turno': f['turno'],
            'sede': f['sede'],
            'dias': f['dias'] if f['conModulos'] else None,
            **({'nota': f['nota']} if f.get('nota') else {}),
            # Como figura en el PDF (las letras con tilde no se pueden decodificar: quedan como ·).
            'nombrePdf': re.sub(r'\s+', ' ', f['asignatura'].replace('\ufffd', '·')).strip(),
        })
    salida = {
        'fuentes': [
            'https://www.frba.utn.edu.ar/static/horarios_sistemas_2023.pdf',
            'https://www.frba.utn.edu.ar/static/HORARIOS2C2023.pdf',
        ],
        'nota': 'Horarios 2023 publicados por FRBA, solo como referencia (sede, turno y días). '
                'dias: módulos 0–6 marcados por día; el PDF no dice la hora de cada módulo. '
                'dias = null: la página del PDF no trae la grilla de módulos.',
        'materias': dict(sorted(por_materia.items())),
    }
    with open(sys.argv[2], 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(salida, fh, ensure_ascii=False, indent=1)
        fh.write('\n')
    print(sum(len(v) for v in por_materia.values()), 'comisiones en', len(por_materia), 'materias')
    print('sin asignar:', '; '.join(sorted(sin_asignar)))


if __name__ == '__main__':
    main()
