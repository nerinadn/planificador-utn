import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { plan } from '../domain/plan';
import { correlativasDe } from '../domain/estado';
import { correlativasTransitivas, desbloquea } from '../domain/correlatividades';
import type { CategoriaElectiva } from '../domain/types';
import { useApp } from './AppContext';
import { info } from './catalogo';

/*
 * Mapa de correlativas. Estructura visual inspirada en correlativas-itba
 * (github.com/Secreto31126/correlativas-itba, MIT): una fila por cuatrimestre, bloques con el
 * color de su año, al enfocar una materia se rellena su cadena de correlativas, se resaltan
 * las que desbloquea y se atenúa el resto. Implementación propia (React + SVG).
 */

interface Flecha {
  d: string;
  tipo: 'cursada' | 'aprobada';
  sentido: 'entra' | 'sale';
}

function Bloque({ id, anual, flexible, activo, anc, dep, onHover }: {
  id: string;
  anual?: boolean;
  flexible?: boolean;
  activo: string | null;
  anc: Set<string>;
  dep: Set<string>;
  onHover: (id: string | null) => void;
}) {
  const { nivel, cursables, rendibles, seleccion, seleccionar, asignacion } = useApp();
  const i = info(id);
  const n = nivel(id);
  const el = i.tipo === 'espacio' ? asignacion[id] : null;
  const clases = [
    'bloque',
    `n${n}`,
    n === 0 && cursables.has(id) ? 'disp' : '',
    rendibles.has(el ?? id) ? 'rend' : '',
    anual ? 'anual' : '',
    flexible ? 'flexible' : '',
    activo === id ? 'foco' : '',
    anc.has(id) ? 'anc' : '',
    dep.has(id) ? 'dep' : '',
    activo && activo !== id && !anc.has(id) && !dep.has(id) ? 'tenue' : '',
    seleccion === id ? 'sel' : '',
  ].join(' ');

  return (
    <button
      type="button"
      data-id={id}
      className={clases}
      title={flexible ? `${i.nombre} (cuatrimestral o anual)` : anual ? `${i.nombre} (anual)` : i.nombre}
      onClick={() => seleccionar(seleccion === id ? null : id)}
      onPointerEnter={(e) => e.pointerType === 'mouse' && onHover(id)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && onHover(null)}
      onFocus={() => onHover(id)}
      onBlur={() => onHover(null)}
    >
      <span>{i.nombreCorto}</span>
      {el && <small>{info(el).nombre}</small>}
    </button>
  );
}

function curva(a: DOMRect, b: DOMRect, base: DOMRect): string {
  const x = (v: number) => v - base.left;
  const y = (v: number) => v - base.top;
  let x1: number, y1: number, x2: number, y2: number, c1x: number, c1y: number, c2x: number, c2y: number;
  if (b.top >= a.bottom - 2) {
    [x1, y1, x2, y2] = [x(a.left + a.width / 2), y(a.bottom), x(b.left + b.width / 2), y(b.top)];
    const m = (y2 - y1) / 2;
    [c1x, c1y, c2x, c2y] = [x1, y1 + m, x2, y2 - m];
  } else if (b.bottom <= a.top + 2) {
    [x1, y1, x2, y2] = [x(a.left + a.width / 2), y(a.top), x(b.left + b.width / 2), y(b.bottom)];
    const m = (y1 - y2) / 2;
    [c1x, c1y, c2x, c2y] = [x1, y1 - m, x2, y2 + m];
  } else {
    const derecha = b.left >= a.right;
    [x1, y1] = [x(derecha ? a.right : a.left), y(a.top + a.height / 2)];
    [x2, y2] = [x(derecha ? b.left : b.right), y(b.top + b.height / 2)];
    const m = (x2 - x1) / 2;
    [c1x, c1y, c2x, c2y] = [x1 + m, y1, x2 - m, y2];
  }
  return `M${x1},${y1} C${c1x},${c1y} ${c2x},${c2y} ${x2},${y2}`;
}

export function MapaView() {
  const { ubicacion, seleccion, estado } = useApp();
  const [hover, setHover] = useState<string | null>(null);
  const [abiertas, setAbiertas] = useState<Record<string, boolean>>({});
  const [flechas, setFlechas] = useState<Flecha[]>([]);
  const [tam, setTam] = useState({ w: 0, h: 0 });
  const cont = useRef<HTMLDivElement>(null);
  const activo = seleccion ?? hover;

  const anc = useMemo(() => new Set(activo ? correlativasTransitivas(plan, activo) : []), [activo]);
  const dep = useMemo(() => new Set(activo ? desbloquea(plan, activo).map((d) => d.id) : []), [activo]);

  useLayoutEffect(() => {
    const el = cont.current;
    if (!el) return;
    const medir = () => {
      const base = el.getBoundingClientRect();
      setTam({ w: el.scrollWidth, h: el.scrollHeight });
      if (!activo) return setFlechas([]);
      const rect = (id: string) => el.querySelector(`[data-id="${id}"]`)?.getBoundingClientRect();
      const r = rect(activo);
      if (!r) return setFlechas([]);
      const out: Flecha[] = [];
      const c = correlativasDe(plan, activo).cursar;
      for (const [ids, tipo] of [[c.cursadas, 'cursada'], [c.aprobadas, 'aprobada']] as const) {
        for (const id of ids) {
          const a = rect(id);
          if (a) out.push({ d: curva(a, r, base), tipo, sentido: 'entra' });
        }
      }
      for (const d of desbloquea(plan, activo)) {
        if (d.para !== 'cursar') continue;
        const b = rect(d.id);
        if (b) out.push({ d: curva(r, b, base), tipo: d.requerido, sentido: 'sale' });
      }
      setFlechas(out);
    };
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, [activo, estado, abiertas]);

  const filas = ubicacion.flatMap((a) => [
    // Anuales y "cuatrimestral o anual" van en la primera fila del año, marcadas aparte.
    { clave: `${a.anioFRBA}-1`, anio: a.anioFRBA, etiqueta: `${a.anioFRBA}° · 1C`, ids: a.c1, anuales: a.anuales, flexibles: a.flexibles },
    { clave: `${a.anioFRBA}-2`, anio: a.anioFRBA, etiqueta: `${a.anioFRBA}° · 2C`, ids: a.c2, anuales: [] as string[], flexibles: [] as string[] },
  ]);
  const props = { activo, anc, dep, onHover: setHover };

  return (
    <div className="mapa-wrap">
      <p className="leyenda muted">
        Tocá una materia para ver su cadena de correlativas (relleno) y lo que desbloquea (borde).{' '}
        <span className="ley-bloque anual" /> anual <span className="ley-bloque flexible" /> cuatr. o anual ·{' '}
        <span className="ley-linea cursada" /> cursada <span className="ley-linea aprobada" /> aprobada ·{' '}
        <span className="ley-bloque disp" /> podés cursar <span className="ley-bloque n3" /> aprobada
      </p>
      <div className="mapa" ref={cont}>
        <svg className="flechas" width={tam.w} height={tam.h} aria-hidden>
          <defs>
            {(['entra', 'sale'] as const).map((s) => (
              <marker key={s} id={`punta-${s}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" className={`punta ${s}`} />
              </marker>
            ))}
          </defs>
          {flechas.map((f, k) => (
            <path key={k} d={f.d} className={`flecha ${f.tipo} ${f.sentido}`} markerEnd={`url(#punta-${f.sentido})`} />
          ))}
        </svg>
        {filas.map((f) => (
          <div key={f.clave} className={`fila-mapa a${f.anio}`}>
            <span className="fila-etq">{f.etiqueta}</span>
            <div className="bloques">
              {f.anuales.map((id) => (
                <Bloque key={id} id={id} anual {...props} />
              ))}
              {f.flexibles.map((id) => (
                <Bloque key={id} id={id} flexible {...props} />
              ))}
              {f.ids.map((id) => (
                <Bloque key={id} id={id} {...props} />
              ))}
            </div>
          </div>
        ))}
        {(['3-4', '5'] as CategoriaElectiva[]).map((cat) => (
          <details
            key={cat}
            className={`electivas-mapa a${cat === '5' ? 5 : 3}`}
            open={!!abiertas[cat]}
            onToggle={(e) => setAbiertas((x) => ({ ...x, [cat]: (e.target as HTMLDetailsElement).open }))}
          >
            <summary>{plan.categoriasElectivas[cat].nombre}</summary>
            <div className="bloques">
              {plan.electivas
                .filter((e) => e.categoria === cat)
                .map((e) => (
                  <Bloque key={e.id} id={e.id} {...props} />
                ))}
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
