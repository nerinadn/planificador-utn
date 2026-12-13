import { plan } from '../domain/plan';
import type { EstadoMateria, TipoEstado } from '../domain/estado';
import type { Duracion } from '../domain/types';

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
