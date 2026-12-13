import { plan } from '../domain/plan';
import type { EstadoMateria, TipoEstado } from '../domain/estado';
import type { AnioFRBA, Duracion, Modalidad } from '../domain/types';

export type TipoItem = 'materia' | 'espacio' | 'electiva';

export interface Info {
  id: string;
  tipo: TipoItem;
  nombre: string;
  nombreCorto: string;
  anioFRBA?: number;
}

const infos = new Map<string, Info>();
for (const m of plan.materias) infos.set(m.id, { id: m.id, tipo: 'materia', nombre: m.nombre, nombreCorto: m.nombreCorto, anioFRBA: m.anioFRBA });
for (const s of plan.espaciosElectivos) infos.set(s.id, { id: s.id, tipo: 'espacio', nombre: s.nombre, nombreCorto: s.nombreCorto, anioFRBA: s.anioFRBA });
for (const e of plan.electivas) infos.set(e.id, { id: e.id, tipo: 'electiva', nombre: e.nombre, nombreCorto: e.nombre });

export const info = (id: string): Info => infos.get(id) ?? { id, tipo: 'materia', nombre: id, nombreCorto: id };

/** Materias y espacios electivos de cada año, en el orden del plan. */
export const porAnio = (anio: AnioFRBA): string[] => [
  ...plan.materias.filter((m) => m.anioFRBA === anio).map((m) => m.id),
  ...plan.espaciosElectivos.filter((s) => s.anioFRBA === anio).map((s) => s.id),
];

export const ANIOS: AnioFRBA[] = [1, 2, 3, 4, 5];

/** Modalidades posibles de una materia, electiva o espacio electivo. */
export function modalidadesDe(id: string): Modalidad[] {
  const m = plan.materias.find((x) => x.id === id) ?? plan.electivas.find((x) => x.id === id);
  if (m) return m.modalidades;
  const s = plan.espaciosElectivos.find((x) => x.id === id);
  return s ? [{ duracion: 'C', horasSemanales: s.horasPlan * 2, horasTotales: s.horasPlan * 32 }] : [];
}

/** 'anual' | 'cuatrimestral' | 'flexible' (cuatrimestral o anual, se elige al planificar). */
export function tipoDuracion(id: string): 'anual' | 'cuatrimestral' | 'flexible' {
  const mods = modalidadesDe(id);
  if (mods.length > 1) return 'flexible';
  return mods[0]?.duracion === 'anual' ? 'anual' : 'cuatrimestral';
}

/** Texto de horas: "6 h" o "10 h cuatr. o 5 h anual". */
export function textoHoras(id: string): string | null {
  const mods = modalidadesDe(id).filter((m) => m.horasSemanales != null);
  if (mods.length === 0) return null;
  if (mods.length === 1) return `${mods[0].horasSemanales} h`;
  return mods.map((m) => `${m.horasSemanales} h ${m.duracion === 'anual' ? 'anual' : 'cuatr.'}`).join(' o ');
}

export const materia = (id: string) => plan.materias.find((m) => m.id === id);
export const espacio = (id: string) => plan.espaciosElectivos.find((s) => s.id === id);
export const electiva = (id: string) => plan.electivas.find((e) => e.id === id);

export const ETIQUETA_ESTADO: Record<TipoEstado, string> = {
  pendiente: 'Pendiente',
  cursando: 'Cursando',
  regular: 'Regular',
  aprobada: 'Aprobada',
  aprobacionDirecta: 'Aprobación directa',
};

export const DURACION: Record<Duracion, string> = {
  anual: 'Anual',
  '1C': '1° cuatrimestre',
  '2C': '2° cuatrimestre',
  C: 'Cuatrimestral',
};

export const ROMANO = ['', 'I', 'II', 'III', 'IV', 'V'];

export function resumenEstado(e: EstadoMateria): string {
  switch (e.estado) {
    case 'aprobada':
    case 'aprobacionDirecta':
      return e.nota != null ? `${ETIQUETA_ESTADO[e.estado]} · ${e.nota}` : `${ETIQUETA_ESTADO[e.estado]} · sin nota`;
    case 'regular':
      return e.fechaFirma ? `Regular · ${formatearFecha(e.fechaFirma)}` : 'Regular';
    case 'cursando':
      return e.periodo ? `Cursando · ${e.periodo}` : 'Cursando';
    default:
      return 'Pendiente';
  }
}

export function formatearFecha(iso: string) {
  const [a, m, d] = iso.split('-');
  return d && m && a ? `${d}/${m}/${a}` : iso;
}

export const hoy = () => new Date().toISOString().slice(0, 10);
