import datos2023 from '../data/horarios-2023.json';
import datos2026 from '../data/horarios-2026.json';
import { comisionesDeFRBA } from '../domain/comisionesFRBA';
import type { Comision } from '../domain/horarios';
import { DIAS, type Dia } from '../domain/horarios';
import { info } from './catalogo';

/**
 * Horarios publicados por FRBA, solo como referencia: sobre todo para saber en qué sede
 * (Medrano, Campus o virtual), turno y días se dicta cada materia. Se usan los de 2026
 * (scripts/horarios_frba.py) y, para las materias que no figuran ahí, los de 2023
 * (scripts/horarios_2023.py).
 */
interface Fila {
  periodo: string;
  comision: string;
  turno: string | null;
  sede: string | null;
  /** Módulos 0–6 marcados por día; null si esa página del PDF no trae la grilla. */
  dias: Partial<Record<Dia, number[]>> | null;
  nota?: string;
  /** La sección del PDF es del plan 2008 (materia con el mismo nombre). */
  plan2008?: boolean;
  nombrePdf: string;
}

const m2026 = datos2026.materias as unknown as Record<string, Fila[]>;
const m2023 = datos2023.materias as unknown as Record<string, Fila[]>;

export const ORIGEN_FRBA = 'FRBA 2026';
/** Comisiones 2026 de FRBA de una materia, listas para el combinador (horas según la tabla de módulos). */
export const precargadas = (id: string): Comision[] => comisionesDeFRBA(id, m2026[id] ?? [], ORIGEN_FRBA);

/** Horarios de referencia de una materia: los de 2026 o, si no figura, los de 2023. */
export function referencia(id: string): { anio: 2026 | 2023 | null; filas: Fila[] } {
  if (m2026[id]?.length) return { anio: 2026, filas: m2026[id] };
  if (m2023[id]?.length) return { anio: 2023, filas: m2023[id] };
  return { anio: null, filas: [] };
}

const CORTO: Record<Dia, string> = { lu: 'Lu', ma: 'Ma', mi: 'Mi', ju: 'Ju', vi: 'Vi', sa: 'Sá' };
const SEDES = ['Medrano', 'Campus', 'Medrano/Campus', 'Virtual'];

/** Mayúsculas, sin tildes ni signos ("·" marca una letra con tilde que el PDF no decodifica). */
const comparable = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z]/g, '');

/** [0,1,2,4] → "0–2, 4" */
function rangos(ms: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < ms.length; i++) {
    let j = i;
    while (j + 1 < ms.length && ms[j + 1] === ms[j] + 1) j++;
    out.push(i === j ? `${ms[i]}` : `${ms[i]}–${ms[j]}`);
    i = j;
  }
  return out.join(', ');
}

function textoDias(f: Fila): string {
  if (!f.dias) return '—';
  const ds = DIAS.filter((d) => f.dias?.[d]?.length);
  if (ds.length === 0) return '—';
  return ds.map((d) => `${CORTO[d]} (mód. ${rangos(f.dias![d]!)})`).join(' · ');
}

/** "Campus 8 · Medrano 3", contando comisiones. */
export function resumenSedes(filas: Fila[]): { sede: string; n: number }[] {
  return SEDES.map((s) => ({ sede: s, n: filas.filter((f) => f.sede === s).length })).filter((x) => x.n > 0);
}

const claseSede = (s: string) => `sede-${s.toLowerCase().replace('/', '-')}`;

export function ReferenciaHorarios({ id, abierto = false }: { id: string; abierto?: boolean }) {
  const { anio, filas } = referencia(id);
  if (!anio) return <p className="muted chico ref-vacia">Sin datos en los horarios de FRBA (2026 ni 2023).</p>;
  const sedes = resumenSedes(filas);
  const nombres = [...new Set(filas.map((f) => f.nombrePdf))];
  const otroNombre = nombres.filter((n) => comparable(n) !== comparable(info(id).nombre));
  const periodos = [...new Set(filas.map((f) => f.periodo))];
  const de2008 = filas.some((f) => f.plan2008);

  return (
    <details className="ref2023" open={abierto}>
      <summary>
        <span>Horarios {anio}</span>
        <span className="ref-sedes">
          {sedes.map((s) => (
            <span key={s.sede} className={`pill ${claseSede(s.sede)}`}>
              {s.sede} {s.n}
            </span>
          ))}
        </span>
      </summary>
      <p className="muted chico">
        {anio === 2026
          ? `Horarios que publicó FRBA para ${periodos.join(' y ')}.`
          : `No figura en los horarios 2026: son los de 2023 (${periodos.join(' y ')}).`}{' '}
        Los días salen de la grilla de módulos del PDF, que no dice a qué hora corresponde cada módulo.
        {sedes.some((s) => s.sede === 'Medrano/Campus') && ' Medrano/Campus: la sede de los encuentros presenciales la define el docente.'}
        {de2008 && ' Las comisiones marcadas «plan 2008» figuran en una sección del plan 2008 con el mismo nombre.'}
        {otroNombre.length > 0 && <> En el PDF figura como «{otroNombre.join('», «')}».</>}
      </p>
      <div className="tabla-scroll">
        <table className="ref-tabla">
          <thead>
            <tr>
              <th>Comisión</th>
              <th>Período</th>
              <th>Turno</th>
              <th>Sede</th>
              <th>Días</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f, i) => (
              <tr key={i}>
                <td>
                  {f.comision}
                  {f.plan2008 && <div className="muted chico">plan 2008</div>}
                </td>
                <td>{f.periodo.replace(` ${anio}`, '')}</td>
                <td>{f.turno ?? '—'}</td>
                <td>{f.sede ?? '—'}</td>
                <td>
                  {textoDias(f)}
                  {f.nota && <div className="muted chico">{f.nota}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
