import datos from '../data/horarios-2023.json';
import { DIAS, type Dia } from '../domain/horarios';
import { info } from './catalogo';

/**
 * Horarios 2023 publicados por FRBA (los últimos disponibles), solo como referencia:
 * sobre todo para saber en qué sede (Medrano, Campus o virtual) se dictó cada materia.
 * Se generan con scripts/horarios_2023.py.
 */
interface Fila {
  periodo: string;
  comision: string;
  turno: string | null;
  sede: string | null;
  /** Módulos 0–6 marcados por día; null si esa página del PDF no trae la grilla. */
  dias: Partial<Record<Dia, number[]>> | null;
  nota?: string;
  nombrePdf: string;
}

const materias = datos.materias as unknown as Record<string, Fila[]>;
export const referencia2023 = (id: string): Fila[] => materias[id] ?? [];

const CORTO: Record<Dia, string> = { lu: 'Lu', ma: 'Ma', mi: 'Mi', ju: 'Ju', vi: 'Vi', sa: 'Sá' };
const SEDES = ['Medrano', 'Campus', 'Virtual'];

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

/** "Campus 8 · Medrano 3", contando comisiones de los dos cuatrimestres de 2023. */
export function resumenSedes(filas: Fila[]): { sede: string; n: number }[] {
  return SEDES.map((s) => ({ sede: s, n: filas.filter((f) => f.sede === s).length })).filter((x) => x.n > 0);
}

export function Referencia2023({ id, abierto = false }: { id: string; abierto?: boolean }) {
  const filas = referencia2023(id);
  if (filas.length === 0)
    return <p className="muted chico ref-vacia">Sin datos en los horarios 2023 de FRBA.</p>;
  const sedes = resumenSedes(filas);
  const nombres = [...new Set(filas.map((f) => f.nombrePdf))];
  const otroNombre = nombres.filter((n) => comparable(n) !== comparable(info(id).nombre));

  return (
    <details className="ref2023" open={abierto}>
      <summary>
        <span>Horarios 2023</span>
        <span className="ref-sedes">
          {sedes.map((s) => (
            <span key={s.sede} className={`pill sede-${s.sede.toLowerCase()}`}>
              {s.sede} {s.n}
            </span>
          ))}
        </span>
      </summary>
      <p className="muted chico">
        Referencia: son los últimos horarios que publicó FRBA ({[...new Set(filas.map((f) => f.periodo))].join(' y ')}). Los días salen de la
        grilla de módulos del PDF, que no dice a qué hora corresponde cada módulo.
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
                <td>{f.comision}</td>
                <td>{f.periodo.replace(' 2023', '')}</td>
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
