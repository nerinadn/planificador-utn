import { useRef } from 'react';
import { DIAS, aHora, restarBloqueo, unirBloqueos, superposicion, type Bloque, type Comision, type Dia } from '../domain/horarios';
import { info } from './catalogo';

const CORTO: Record<Dia, string> = { lu: 'Lu', ma: 'Ma', mi: 'Mi', ju: 'Ju', vi: 'Vi', sa: 'Sá' };

// ---------- Grilla para marcar franjas bloqueadas ----------

const PASO = 30;
const DESDE = 7 * 60;
const HASTA = 24 * 60;
const FRANJAS = Array.from({ length: (HASTA - DESDE) / PASO }, (_, i) => DESDE + i * PASO);

/**
 * Tocá o arrastrá (con mouse) sobre las celdas para marcar o desmarcar horarios en que no podés cursar.
 * En el celular se marca de a una celda para no interferir con el scroll.
 */
export function GrillaBloqueos({ bloqueos, onChange }: { bloqueos: Bloque[]; onChange: (b: Bloque[]) => void }) {
  const modo = useRef<'marcar' | 'desmarcar' | null>(null);
  const actual = useRef(bloqueos);
  actual.current = bloqueos;

  const bloqueada = (dia: Dia, t: number) => bloqueos.some((b) => superposicion(b, { dia, inicio: t, fin: t + PASO }) > 0);

  const aplicar = (dia: Dia, t: number) => {
    const celda = { dia, inicio: t, fin: t + PASO };
    const b = actual.current;
    const nuevo = modo.current === 'marcar' ? unirBloqueos([...b, celda]) : restarBloqueo(b, celda);
    actual.current = nuevo;
    onChange(nuevo);
  };

  const celdaDe = (x: number, y: number) => {
    const el = document.elementFromPoint(x, y) as HTMLElement | null;
    const d = el?.dataset;
    return d?.dia && d.t ? { dia: d.dia as Dia, t: Number(d.t) } : null;
  };

  return (
    <div
      className="grilla-bloqueos"
      onPointerMove={(e) => {
        if (!modo.current || e.pointerType !== 'mouse') return;
        const c = celdaDe(e.clientX, e.clientY);
        if (c && bloqueada(c.dia, c.t) !== (modo.current === 'marcar')) aplicar(c.dia, c.t);
      }}
      onPointerUp={() => (modo.current = null)}
      onPointerLeave={() => (modo.current = null)}
      onPointerCancel={() => (modo.current = null)}
      role="grid"
      aria-label="Horarios en que no podés cursar"
    >
      <div className="gb-esquina" />
      {DIAS.map((d) => (
        <div key={d} className="gb-dia">
          {CORTO[d]}
        </div>
      ))}
      {FRANJAS.map((t) => (
        <div key={t} className="gb-fila" role="row">
          <div className="gb-hora">{t % 60 === 0 ? aHora(t) : ''}</div>
          {DIAS.map((d) => {
            const on = bloqueada(d, t);
            return (
              <button
                key={d}
                type="button"
                role="gridcell"
                className={`gb-celda ${on ? 'on' : ''} ${t % 60 === 0 ? 'hora' : ''}`}
                data-dia={d}
                data-t={t}
                aria-pressed={on}
                aria-label={`${CORTO[d]} ${aHora(t)}–${aHora(t + PASO)}`}
                onPointerDown={(e) => {
                  modo.current = on ? 'desmarcar' : 'marcar';
                  aplicar(d, t);
                  if (e.pointerType === 'mouse') (e.target as HTMLElement).releasePointerCapture?.(e.pointerId);
                  else modo.current = null;
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return;
                  e.preventDefault();
                  modo.current = on ? 'desmarcar' : 'marcar';
                  aplicar(d, t);
                  modo.current = null;
                }}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ---------- Grilla semanal de una combinación ----------

const ESCALA = 0.9; // px por minuto

interface Evento {
  comision: Comision;
  bloque: Bloque;
  color: number;
  carril: number;
  carriles: number;
}

/** Reparte en carriles las clases que se pisan, para dibujarlas lado a lado. */
function carriles(eventos: Omit<Evento, 'carril' | 'carriles'>[]): Evento[] {
  const res: Evento[] = [];
  for (const d of DIAS) {
    const l = eventos.filter((e) => e.bloque.dia === d).sort((a, b) => a.bloque.inicio - b.bloque.inicio);
    // grupos de clases que se pisan entre sí (en cadena)
    let grupo: Evento[] = [];
    let finGrupo = -1;
    const cerrar = () => {
      const n = Math.max(1, ...grupo.map((g) => g.carril + 1));
      grupo.forEach((g) => (g.carriles = n));
      res.push(...grupo);
      grupo = [];
    };
    for (const e of l) {
      if (e.bloque.inicio >= finGrupo && grupo.length) cerrar();
      const ocupados = new Set(grupo.filter((g) => g.bloque.fin > e.bloque.inicio).map((g) => g.carril));
      let c = 0;
      while (ocupados.has(c)) c++;
      grupo.push({ ...e, carril: c, carriles: 1 });
      finGrupo = Math.max(finGrupo, e.bloque.fin);
    }
    if (grupo.length) cerrar();
  }
  return res;
}

export function GrillaSemanal({
  comisiones,
  colorDe,
  bloqueos,
}: {
  comisiones: Comision[];
  colorDe: (materiaId: string) => number;
  bloqueos: Bloque[];
}) {
  const bloques = comisiones.flatMap((c) => c.bloques);
  const min = Math.min(8 * 60, ...bloques.map((b) => b.inicio));
  const max = Math.max(22 * 60, ...bloques.map((b) => b.fin));
  const desde = Math.floor(min / 60) * 60;
  const hasta = Math.ceil(max / 60) * 60;
  const alto = (hasta - desde) * ESCALA;
  const horas = Array.from({ length: (hasta - desde) / 60 }, (_, i) => desde + i * 60);
  const eventos = carriles(
    comisiones.flatMap((c) => c.bloques.map((b) => ({ comision: c, bloque: b, color: colorDe(c.materiaId) }))),
  );

  return (
    <div className="semana" style={{ ['--hora' as string]: `${60 * ESCALA}px` }}>
      <div className="sem-cab">
        <div />
        {DIAS.map((d) => (
          <div key={d}>{CORTO[d]}</div>
        ))}
      </div>
      <div className="sem-cuerpo" style={{ height: alto }}>
        <div className="sem-horas">
          {horas.map((h) => (
            <span key={h} style={{ top: (h - desde) * ESCALA }}>
              {aHora(h)}
            </span>
          ))}
        </div>
        {DIAS.map((d) => (
          <div key={d} className="sem-dia">
            {bloqueos
              .filter((b) => b.dia === d && b.fin > desde && b.inicio < hasta)
              .map((b, i) => (
                <div
                  key={`b${i}`}
                  className="sem-bloqueo"
                  style={{ top: (Math.max(b.inicio, desde) - desde) * ESCALA, height: (Math.min(b.fin, hasta) - Math.max(b.inicio, desde)) * ESCALA }}
                />
              ))}
            {eventos
              .filter((e) => e.bloque.dia === d)
              .map((e, i) => (
                <div
                  key={i}
                  className={`sem-clase m${e.color}`}
                  style={{
                    top: (e.bloque.inicio - desde) * ESCALA,
                    height: (e.bloque.fin - e.bloque.inicio) * ESCALA,
                    left: `${(e.carril / e.carriles) * 100}%`,
                    width: `${100 / e.carriles}%`,
                  }}
                  title={`${info(e.comision.materiaId).nombre} · ${e.comision.codigo} · ${aHora(e.bloque.inicio)}–${aHora(e.bloque.fin)} · ${e.comision.sede}`}
                >
                  <strong>{info(e.comision.materiaId).nombreCorto}</strong>
                  <span>{e.comision.codigo}</span>
                  <span>
                    {aHora(e.bloque.inicio)}–{aHora(e.bloque.fin)}
                  </span>
                  <span>{e.comision.sede}</span>
                </div>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}
