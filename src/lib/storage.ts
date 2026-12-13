import { estadoVacio, validarEstado, type EstadoUsuario } from '../domain/estado';
import type { Plan } from '../domain/types';

const CLAVE_ESTADO = 'planificador-utn:estado:v1';

/** Formato del archivo exportado. Las etapas siguientes agregan claves (horarios, escenarios). */
export interface Exportacion {
  formato: 'planificador-utn';
  version: 1;
  exportado: string;
  estado: EstadoUsuario;
}

export function cargarEstado(plan: Plan): EstadoUsuario {
  try {
    const raw = localStorage.getItem(CLAVE_ESTADO);
    if (!raw) return estadoVacio();
    const u = JSON.parse(raw) as EstadoUsuario;
    const errores = validarEstado(plan, u);
    if (errores.length) console.warn('Estado guardado con problemas:', errores);
    return { ...estadoVacio(), ...u };
  } catch (e) {
    console.error('No se pudo leer el estado guardado', e);
    return estadoVacio();
  }
}

export function guardarEstado(u: EstadoUsuario) {
  localStorage.setItem(CLAVE_ESTADO, JSON.stringify(u));
}

export function descargarJSON(u: EstadoUsuario) {
  const datos: Exportacion = { formato: 'planificador-utn', version: 1, exportado: new Date().toISOString(), estado: u };
  const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `planificador-utn-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export type ResultadoImportacion = { ok: true; estado: EstadoUsuario } | { ok: false; errores: string[] };

export function interpretarImportacion(plan: Plan, texto: string): ResultadoImportacion {
  let datos: unknown;
  try {
    datos = JSON.parse(texto);
  } catch {
    return { ok: false, errores: ['El archivo no es un JSON válido.'] };
  }
  const d = datos as Partial<Exportacion>;
  if (d?.formato !== 'planificador-utn' || !d.estado) {
    return { ok: false, errores: ['El archivo no es una exportación de este planificador.'] };
  }
  const errores = validarEstado(plan, d.estado);
  if (errores.length) return { ok: false, errores };
  return { ok: true, estado: { ...estadoVacio(), ...d.estado } };
}

export type Tema = 'auto' | 'claro' | 'oscuro';
const CLAVE_TEMA = 'planificador-utn:tema';

export const cargarTema = (): Tema => (localStorage.getItem(CLAVE_TEMA) as Tema) ?? 'auto';

export function aplicarTema(t: Tema) {
  localStorage.setItem(CLAVE_TEMA, t);
  if (t === 'auto') delete document.documentElement.dataset.tema;
  else document.documentElement.dataset.tema = t;
}
