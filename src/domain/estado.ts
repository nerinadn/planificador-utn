import type { CategoriaElectiva, Correlativas, Plan } from './types';

/**
 * Estado de una materia (obligatoria o electiva concreta) para el usuario.
 * La regularidad no vence: Ord. 1549, cap. 7, ap. 7.1.2 ("el cursado no tendrá vencimiento").
 */
export type EstadoMateria =
  | { estado: 'pendiente' }
  | { estado: 'cursando'; periodo?: string }
  | { estado: 'regular'; fechaFirma?: string }
  | { estado: 'aprobada'; nota: number | null; fecha: string }
  | { estado: 'aprobacionDirecta'; nota: number | null; fecha: string };

export type TipoEstado = EstadoMateria['estado'];

/** Datos del usuario: estado por id de materia/electiva y qué electiva ocupa cada espacio. */
export interface EstadoUsuario {
  version: 1;
  materias: Record<string, EstadoMateria>;
  /** espacioElectivo.id → electiva.id */
  electivasAsignadas: Record<string, string>;
  /** Cuatrimestre fijado a mano para materias/espacios cuatrimestrales (si falta, se ubica automáticamente). */
  cuatrimestres?: Record<string, '1C' | '2C'>;
  /** Modalidad elegida para materias con más de una (básicas: 'C' o 'anual'). */
  modalidades?: Record<string, 'C' | 'anual'>;
}

export const estadoVacio = (): EstadoUsuario => ({ version: 1, materias: {}, electivasAsignadas: {} });

/** 0 pendiente · 1 cursando · 2 regular · 3 aprobada (final o aprobación directa). */
export type Nivel = 0 | 1 | 2 | 3;

const NIVEL: Record<TipoEstado, Nivel> = {
  pendiente: 0,
  cursando: 1,
  regular: 2,
  aprobada: 3,
  aprobacionDirecta: 3,
};

export const estadoDe = (u: EstadoUsuario, id: string): EstadoMateria => u.materias[id] ?? { estado: 'pendiente' };

/** Nivel de avance de una materia o electiva concreta (para espacios electivos, ver nivelEspacio). */
export function nivelDe(u: EstadoUsuario, id: string): Nivel {
  return NIVEL[estadoDe(u, id).estado];
}

export const estaAprobada = (u: EstadoUsuario, id: string) => nivelDe(u, id) === 3;
export const estaRegularizada = (u: EstadoUsuario, id: string) => nivelDe(u, id) >= 2;

export function nota(u: EstadoUsuario, id: string): number | null {
  const e = estadoDe(u, id);
  return e.estado === 'aprobada' || e.estado === 'aprobacionDirecta' ? e.nota : null;
}

/** Valida un estado (ej. al importar un JSON). Devuelve problemas encontrados. */
export function validarEstado(plan: Plan, u: unknown): string[] {
  const errores: string[] = [];
  if (typeof u !== 'object' || u === null) return ['el estado no es un objeto'];
  const x = u as Partial<EstadoUsuario>;
  if (x.version !== 1) errores.push(`versión de estado no soportada: ${String(x.version)}`);
  const ids = new Set([...plan.materias.map((m) => m.id), ...plan.electivas.map((e) => e.id)]);
  for (const [id, e] of Object.entries(x.materias ?? {})) {
    if (!ids.has(id)) errores.push(`materia desconocida: ${id}`);
    if (!(e?.estado in NIVEL)) errores.push(`${id}: estado inválido`);
    if (e?.estado === 'aprobada' || e?.estado === 'aprobacionDirecta') {
      if (e.nota != null && !(Number.isFinite(e.nota) && e.nota >= 1 && e.nota <= 10)) {
        errores.push(`${id}: nota fuera de rango (1–10)`);
      }
      if (!e.fecha) errores.push(`${id}: falta la fecha`);
    }
  }
  const espacios = new Map(plan.espaciosElectivos.map((s) => [s.id, s]));
  const electivas = new Map(plan.electivas.map((e) => [e.id, e]));
  const usadas = new Set<string>();
  for (const [esp, el] of Object.entries(x.electivasAsignadas ?? {})) {
    const s = espacios.get(esp);
    const e = electivas.get(el);
    if (!s) errores.push(`espacio electivo desconocido: ${esp}`);
    if (!e) errores.push(`electiva desconocida: ${el}`);
    if (s && e && s.categoria !== e.categoria) errores.push(`${el} no es de la categoría de ${esp}`);
    if (usadas.has(el)) errores.push(`${el} asignada a más de un espacio`);
    usadas.add(el);
  }
  for (const [id, c] of Object.entries(x.cuatrimestres ?? {})) {
    if (!ids.has(id) && !espacios.has(id)) errores.push(`cuatrimestre para id desconocido: ${id}`);
    if (c !== '1C' && c !== '2C') errores.push(`${id}: cuatrimestre inválido`);
  }
  for (const [id, mod] of Object.entries(x.modalidades ?? {})) {
    const m = plan.materias.find((mm) => mm.id === id);
    if (!m) errores.push(`modalidad para materia desconocida: ${id}`);
    else if (!m.modalidades.some((mm) => mm.duracion === mod)) errores.push(`${id}: modalidad ${mod} no disponible`);
  }
  return errores;
}

/**
 * Resuelve qué electiva ocupa cada espacio: primero las asignaciones explícitas;
 * los espacios libres se completan con las electivas de la misma categoría que tengan
 * más avance y no estén usadas (en orden de año del espacio).
 */
export function asignacionElectivas(plan: Plan, u: EstadoUsuario): Record<string, string | null> {
  const res: Record<string, string | null> = {};
  const usadas = new Set<string>();
  for (const s of plan.espaciosElectivos) {
    const el = u.electivasAsignadas[s.id];
    if (el) {
      res[s.id] = el;
      usadas.add(el);
    }
  }
  const candidatas = (cat: CategoriaElectiva) =>
    plan.electivas
      .filter((e) => e.categoria === cat && !usadas.has(e.id) && nivelDe(u, e.id) > 0)
      .sort((a, b) => nivelDe(u, b.id) - nivelDe(u, a.id));
  for (const s of [...plan.espaciosElectivos].sort((a, b) => a.anioFRBA - b.anioFRBA)) {
    if (res[s.id]) continue;
    const c = candidatas(s.categoria)[0];
    res[s.id] = c?.id ?? null;
    if (c) usadas.add(c.id);
  }
  return res;
}

/** Nivel de un espacio electivo según la electiva que lo ocupa. */
export function nivelEspacio(plan: Plan, u: EstadoUsuario, espacioId: string): Nivel {
  const el = asignacionElectivas(plan, u)[espacioId];
  return el ? nivelDe(u, el) : 0;
}

/** Correlativas de cualquier id cursable: materia, electiva concreta o espacio electivo (usa la categoría). */
export function correlativasDe(plan: Plan, id: string): Correlativas {
  const m = plan.materias.find((x) => x.id === id) ?? plan.electivas.find((x) => x.id === id);
  if (m) return m.correlativas;
  const s = plan.espaciosElectivos.find((x) => x.id === id);
  if (s) return plan.categoriasElectivas[s.categoria].correlativas;
  throw new Error(`id desconocido: ${id}`);
}
