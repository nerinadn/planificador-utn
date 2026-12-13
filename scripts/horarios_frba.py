"""Genera un JSON de horarios de referencia a partir de los PDF de horarios de FRBA (2026 en adelante).

Los PDF dibujan una grilla por día con un casillero por módulo y pintan (negro o gris) los
módulos de cada curso. Las letras n/N que traen debajo no siempre están, así que se leen
los rectángulos pintados: las columnas salen de las líneas verticales de la grilla y el
número de módulo de la cabecera (0–6) cuando la tiene; si no, se numeran 0–6 dentro de cada
día. No traen a qué hora corresponde cada módulo: se guardan día, módulos, turno y sede.

Uso:
  pip install pdfplumber
  python scripts/horarios_frba.py src/data/plan-2023.json src/data/horarios-2026.json \
      "1C/Anual 2026=HORARIOS SISTEMAS 2026.pdf" "1C/Anual 2026=UDB MATEMATICA 2026.pdf" ...

Solo se asignan a materias del plan 2023 las filas cuyo nombre es el de esa materia (o una
abreviatura evidente) y que no están en una sección del plan 2008 ("(PLAN K08)").
"""
import sys, re, json, os

sys.path.insert(0, os.path.dirname(__file__))
from horarios_2023 import lineas, palabras, arreglar_nota, normalizar, asignar, DIAS, SEDES, DIV_RE, COD_RE  # noqa: E402

import pdfplumber

NOMBRES_DIA = {'LUNES': 'lu', 'MARTES': 'ma', 'MIERCOL.': 'mi', 'MIERCOLES': 'mi', 'JUEVES': 'ju', 'VIERNES': 'vi', 'SABADO': 'sa'}
FIN_GRILLA = ('MODALIDAD', 'SEDE', 'ANEXO')


def nombre_dia(t):
    return NOMBRES_DIA.get(normalizar(t))


def blanco(color):
    if color is None:
        return True
    c = color if isinstance(color, (list, tuple)) else (color,)
    if len(c) == 1:
        return c[0] >= 0.95
    if len(c) == 3:
        return min(c) >= 0.95
    if len(c) == 4:  # CMYK
        return max(c) <= 0.05
    return False


def verticales(p):
    """x de las líneas verticales (rects finos y líneas), con su rango vertical."""
    vs = []
    for r in p.rects:
        if r['width'] <= 2.6 and r['height'] >= 6:
            vs.append(((r['x0'] + r['x1']) / 2, r['top'], r['bottom']))
    for l in p.lines:
        if abs(l['x0'] - l['x1']) < 0.8 and l['bottom'] - l['top'] >= 6:
            vs.append((l['x0'], l['top'], l['bottom']))
    # Grillas dibujadas como casilleros (rects del tamaño de una celda): sus bordes izquierdo y derecho.
    for r in p.rects:
        if 3 < r['width'] <= 40 and 6 <= r['height'] <= 25:
            vs.append((r['x0'], r['top'], r['bottom']))
            vs.append((r['x1'], r['top'], r['bottom']))
    for c in getattr(p, 'curves', []):
        pts = c.get('pts') or []
        if len(pts) == 2 and abs(pts[0][0] - pts[1][0]) < 0.8 and abs(pts[0][1] - pts[1][1]) >= 6:
            vs.append((pts[0][0], c['top'], c['bottom']))
    return vs


def pintados(p):
    return [r for r in p.rects if r.get('fill') and r['width'] > 3 and r['height'] > 3 and not blanco(r.get('non_stroking_color'))]


def tablas(ls):
    """Cabeceras de tabla: una línea con los nombres de los días (LUNES ... SABADO)."""
    res = []
    for i, l in enumerate(ls):
        ws = palabras(l['chars'])
        dias = [(nombre_dia(w['text']), w) for w in ws if nombre_dia(w['text'])]
        if len({d for d, _ in dias}) >= 5:
            fin = next((w for w in ws if normalizar(w['text']) in FIN_GRILLA and w['x0'] > dias[-1][1]['x1']), None)
            res.append({'i': i, 'top': l['top'], 'dias': dias, 'fin_x': fin['x0'] if fin else None})
    return res


def columnas(tabla, ls, vs, filas):
    """Casilleros de módulo de una tabla: [(x0, x1, dia, modulo)].

    filas: (top, bottom, x1 de la división) de las filas de datos de la tabla. Se calculan una vez por tabla: en
    una fila con módulos pintados o anotaciones encima pueden faltar las líneas de la grilla.
    """
    dias = tabla['dias']
    x_ini = dias[0][1]['x0'] - 40
    x_fin = tabla['fin_x'] if tabla['fin_x'] else dias[-1][1]['x1'] + 40
    primera = min(f[0] for f in filas)
    div_x1 = max(f[2] for f in filas)
    # Números de módulo de la cabecera (si los hay), entre la línea de días y la primera fila
    digitos = []
    for l in ls[tabla['i'] + 1:]:
        if l['top'] > primera - 1:
            break
        ds = [c for c in l['chars'] if c['text'] in '0123456' and x_ini <= c['x0'] <= x_fin]
        if len(ds) >= 30:
            digitos = sorted(ds, key=lambda c: c['x0'])
            break
    res = []
    if digitos:
        cx = [(c['x0'] + c['x1']) / 2 for c in digitos]
        bordes = [cx[0] - (cx[1] - cx[0]) / 2] + [(a + b) / 2 for a, b in zip(cx, cx[1:])] + [cx[-1] + (cx[-1] - cx[-2]) / 2]
        dia_i, prev = 0, None
        for k, c in enumerate(digitos):
            d = int(c['text'])
            if prev is not None and d <= prev:
                dia_i += 1
            prev = d
            if dia_i < 6:
                res.append((bordes[k], bordes[k + 1], DIAS[dia_i], d))
        return res
    # Sin números: líneas verticales que cruzan alguna fila de datos de la tabla
    xs = sorted(x for x, t, b in vs if x_ini <= x <= x_fin + 1 and any(t <= f[0] + 2 and b >= f[0] + 4 for f in filas))
    xs = [x for i, x in enumerate(xs) if i == 0 or x - xs[i - 1] > 1.5]
    if len(xs) < 2:
        return []
    # La grilla empieza en la primera línea a la derecha de la columna de división
    inicio = min((x for x in xs if x >= div_x1 - 0.5), default=xs[0])
    fin = min((x for x in xs if x >= (tabla['fin_x'] or dias[-1][1]['x1']) - 1), default=xs[-1])
    xs = [x for x in xs if inicio - 0.5 <= x <= fin + 0.5]
    celdas = [(a, b) for a, b in zip(xs, xs[1:]) if b - a > 3]
    # Cada casillero va al día cuyo nombre está más cerca; 0–6 dentro del día
    centros = [((w['x0'] + w['x1']) / 2, d) for d, w in dias]
    por_dia = {}
    for a, b in celdas:
        d = min(centros, key=lambda c: abs(c[0] - (a + b) / 2))[1]
        por_dia.setdefault(d, []).append((a, b))
    for d, cs in por_dia.items():
        for m, (a, b) in enumerate(cs):
            res.append((a, b, d, m))
    return res


def procesar(pdf_path, etiqueta):
    out, avisos = [], []
    pdf = pdfplumber.open(pdf_path)
    for npag, p in enumerate(pdf.pages):
        if not p.chars:
            continue
        ls = lineas(p.chars)
        vs = verticales(p)
        pint = pintados(p)
        tbs = tablas(ls)
        tabla_de = lambda top: max((t for t in tbs if t['top'] < top), key=lambda t: t['top'], default=None)
        filas_tabla = {}
        for l in ls:
            if any(DIV_RE.match(w['text']) for w in palabras(l['chars'])):
                t = tabla_de(l['top'])
                if t:
                    dv = next(w for w in palabras(l['chars']) if DIV_RE.match(w['text']))
                    filas_tabla.setdefault(t['i'], []).append((min(c['top'] for c in l['chars']), max(c['bottom'] for c in l['chars']), dv['x1']))
        cols_tabla = {i: columnas(next(t for t in tbs if t['i'] == i), ls, vs, fs) for i, fs in filas_tabla.items()}
        titulo = ''
        for li, l in enumerate(ls):
            ws = palabras(l['chars'])
            txt = ' '.join(w['text'] for w in ws)
            div = next((w for w in ws if DIV_RE.match(w['text'])), None)
            if not div:
                if re.search(r'PLAN K|\(K\d\d|ELECTIVAS', normalizar(txt)) or len(re.sub(r'[^A-Za-z]', '', txt)) >= 6 and not re.search(r'TURNO|SEDE|MODALIDAD|ANEXO|INFORMACI.N IMPORTANTE|ENCUENTROS', normalizar(txt)) and not any(nombre_dia(w['text']) for w in ws) and not re.search(r'C.DIGO|ASIGNATURA', normalizar(txt)):
                    titulo = txt
                continue
            tabla = tabla_de(l['top'])
            if not tabla:
                continue
            top = min(c['top'] for c in l['chars'])
            bottom = max(c['bottom'] for c in l['chars'])
            cy = (top + bottom) / 2
            cols = cols_tabla.get(tabla['i'], [])
            marcas = {}
            for r in pint:
                if not (r['top'] - 0.5 <= cy <= r['bottom'] + 0.5):
                    continue
                for a, b, d, m in cols:
                    if r['x0'] - 0.8 <= (a + b) / 2 <= r['x1'] + 0.8:
                        marcas.setdefault(d, set()).add(m)
            n_cols = len(cols)
            if n_cols < 36:
                avisos.append(f'p{npag + 1} {div["text"]}: {n_cols} casilleros')
            # Anotaciones dentro de la grilla (ej. "HORARIO DE 17:30 A 19:00 HS.")
            g0 = cols[0][0] if cols else 0
            g1 = cols[-1][1] if cols else -1
            nota = ' '.join(w['text'] for w in ws if g0 <= w['x0'] and w['x1'] <= g1 + 1 and not re.fullmatch(r'[nNmM]+', w['text']))
            # Letras sueltas que quedan debajo de los casilleros (n, N, b...): no son una aclaración.
            if re.fullmatch(r'[A-Za-z](?: [A-Za-z])*', nota):
                nota = ''
            codigo = next((w['text'] for w in ws if COD_RE.match(w['text']) and w['x1'] < div['x0']), None)
            if codigo and re.fullmatch(r'\d{5}', codigo):
                codigo = '0' + codigo
            antes = [w for w in ws if w['x1'] <= div['x0'] + 0.5 and not COD_RE.match(w['text'])]
            # Nombre: palabras antes de A/C y turno (las dos o tres palabras cortas que preceden a la división)
            partes = [w['text'] for w in antes]
            medio = []
            while partes and (re.fullmatch(r'[AC]|Ma.|MA..?|T|N|TARDE|NOCHE|AT|AN|AM', partes[-1]) or len(medio) == 0 and re.fullmatch(r'[ACTN]{1,2}', partes[-1])):
                medio.insert(0, partes.pop())
            nombre = ' '.join(partes)
            if not nombre and codigo:
                # Nombre en dos líneas (arriba y abajo de la fila, sin código ni división)
                cod_w = next(w for w in ws if w['text'] == codigo or w['text'] == codigo.lstrip('0'))
                trozos = []
                for vec in (ls[li - 1] if li > 0 else None, ls[li + 1] if li + 1 < len(ls) else None):
                    if vec and abs(vec['top'] - l['top']) < 14:
                        vw = palabras(vec['chars'])
                        if not any(DIV_RE.match(w['text']) or COD_RE.match(w['text']) for w in vw):
                            trozos += [w['text'] for w in vw if w['x0'] > cod_w['x1'] and w['x1'] < div['x0'] - 40]
                nombre = ' '.join(trozos)
            medio_txt = normalizar(' '.join(medio))
            turno = None
            if re.search(r'MA\.?|MA.ANA|MA\W', medio_txt) or re.search(r'(^| )MA', medio_txt):
                turno = 'mañana'
            elif re.search(r'(^| |A|C)N($| )|NOCHE', medio_txt):
                turno = 'noche'
            elif re.search(r'(^| |A|C)T($| )|TARDE', medio_txt):
                turno = 'tarde'
            g_fin = g1 if cols else div['x1']
            sede = next((SEDES[w['text'].upper()] for w in ws if w['text'].upper() in SEDES and w['x0'] > g_fin), None)
            if sede is None and re.search(r'MEDRANO/CAMPUS', txt.upper()):
                sede = 'Medrano/Campus'
            out.append({
                'fuente': etiqueta,
                'pagina': npag + 1,
                'seccion': titulo,
                'asignatura': nombre.strip(),
                'codigo': codigo,
                'div': div['text'].upper(),
                'turno': turno,
                'sede': sede,
                'nota': arreglar_nota(nota) or None,
                'dias': {d: sorted(m) for d, m in sorted(marcas.items(), key=lambda kv: DIAS.index(kv[0]))},
            })
    return out, avisos


def asignar_2026(nombre, plan):
    """Equivalencias del script 2023 y, además, el nombre completo de una materia del plan 2023."""
    # Sin aclaraciones entre paréntesis: "(K08 - 4TO NIVEL)", "(MACHINE LEARNING)"
    # Primero el nombre completo de una obligatoria ("." = letra con tilde que el PDF no decodifica):
    # así "BASES DE DATOS" no se toma como prefijo de la electiva "Bases de Datos NoSQL".
    for nom in (nombre, re.sub(r'\s*\(.*$', '', nombre)):
        if not nom.strip():
            continue
        rx = re.compile(re.escape(normalizar(nom)).replace('\\.', '.'))
        id_ = next((m['id'] for m in plan['materias'] if rx.fullmatch(normalizar(m['nombre']))), None)
        if id_:
            return id_
        id_ = asignar(nom, plan['electivas'])
        if id_:
            return id_
    return None


def main():
    plan = json.load(open(sys.argv[1], encoding='utf-8'))
    ids_validos = {m['id'] for m in plan['materias']} | {e['id'] for e in plan['electivas']}
    filas, avisos, fuentes = [], [], []
    for arg in sys.argv[3:]:
        et, path = arg.split('=', 1)
        f, a = procesar(path, et)
        filas += f
        avisos += [f'{os.path.basename(path)} {x}' for x in a]
        fuentes.append(f'{et}: {os.path.basename(path)}')
    # K: Sistemas. Z y V: básicas compartidas (Inglés, Matemática, Legislación, Economía).
    filas = [f for f in filas if f['div'][0] in 'KZV']
    # Secciones que el PDF marca solo como plan 2008 (ej. "ELECTIVAS 5° nivel (K08)"): se guardan
    # igual si el nombre es el de una materia del plan 2023, pero marcadas.
    for f in filas:
        sec = normalizar(f['seccion']).replace(' ', '')
        f['plan2008'] = 'K08' in sec and 'K23' not in sec
    por_codigo = {}
    for f in filas:
        id_ = asignar_2026(f['asignatura'], plan) if f['asignatura'] else None
        if id_ and f['codigo']:
            por_codigo.setdefault(f['codigo'], set()).add(id_)
    por_codigo = {k: next(iter(v)) for k, v in por_codigo.items() if len(v) == 1}
    por_materia, sin_asignar = {}, set()
    for f in filas:
        id_ = (asignar_2026(f['asignatura'], plan) if f['asignatura'] else None) or por_codigo.get(f['codigo'])
        if not id_:
            sin_asignar.add(f"{normalizar(f['asignatura']) or '(sin nombre)'} [{f['codigo']}]")
            continue
        assert id_ in ids_validos, id_
        por_materia.setdefault(id_, []).append({
            'periodo': f['fuente'],
            'comision': f['div'],
            'turno': f['turno'],
            'sede': f['sede'],
            'dias': f['dias'],
            **({'nota': f['nota']} if f.get('nota') else {}),
            **({'plan2008': True} if f['plan2008'] else {}),
            'nombrePdf': re.sub(r'\s+', ' ', f['asignatura'].replace('�', '·')).strip(),
        })
    salida = {
        'fuentes': fuentes,
        'nota': 'Horarios FRBA de referencia (sede, turno y días). dias: módulos marcados por día; '
                'el PDF no dice la hora de cada módulo. En los PDF sin números de módulo en la cabecera '
                '(Matemática, Legislación y Economía) el número se infiere por la posición del casillero '
                '(0 = el primero del día). plan2008: la sección del PDF es del plan 2008 (mismo nombre).',
        'materias': dict(sorted(por_materia.items())),
    }
    with open(sys.argv[2], 'w', encoding='utf-8', newline='\n') as fh:
        json.dump(salida, fh, ensure_ascii=False, indent=1)
        fh.write('\n')
    print(sum(len(v) for v in por_materia.values()), 'comisiones en', len(por_materia), 'materias')
    print('sin asignar:', '; '.join(sorted(sin_asignar)))
    if avisos:
        print('avisos:', '; '.join(avisos[:30]))


if __name__ == '__main__':
    main()
