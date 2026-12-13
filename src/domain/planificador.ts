/**
 * Planificador a futuro (puro, sin UI).
 *
 * Línea de tiempo por año: turno de febrero < 1° cuatrimestre < turno de julio < 2° cuatrimestre
 * < turno de diciembre. Cada posición tiene un "orden" numérico (anio × 5 + k) para comparar.
 *
 * Estado proyectado en un momento: el estado real, más lo planificado que termina antes:
 * las cursadas cuentan como regularizadas (o aprobadas si se marcan con promoción) y los
 * finales como aprobados. Lo que se está cursando hoy cuenta como regularizado.
 */
import { asignacionElectivas, correlativasDe, type EstadoMateria, type EstadoUsuario, type Nivel } from './estado';
import { nivelId, previasDe, puedeCursar, puedeRendir, type Faltante } from './correlatividades';
import type { Modalidad, Plan } from './types';

export type Cuatri = 1 | 2;
export type TurnoExamen = 'feb' | 'jul' | 'dic';
export type ModalidadCursada = 'C' | 'anual';

export interface Momento {
  anio: number;
  c: Cuatri;
}

/** Una materia o espacio electivo planificado para cursar. Las anuales empiezan en 1C y ocupan el año. */
export interface Cursada {
  id: string;
  anio: number;
  c: Cuatri;
  modalidad: ModalidadCursada;
  /** Aprobación directa (promoción): cuenta como aprobada al terminar, sin final. */
  promocion?: boolean;
}

export interface FinalPlan {
  id: string;
  anio: number;
  turno: TurnoExamen;
}

export interface Escenario {
  id: string;
  nombre: string;
  /** Primer cuatrimestre que se planifica. */
  inicio: Momento;
  cursadas: Cursada[];
  finales: FinalPlan[];
}

export interface EstadoPlanificador {
  escenarios: Escenario[];
  activo: string | null;
}

export const planificadorVacio = (): EstadoPlanificador => ({ escenarios: [], activo: null });

// ---------- línea de tiempo ----------

const K_TURNO: Record<TurnoExamen, number> = { feb: 0, jul: 2, dic: 4 };
export const ordenCuatri = (anio: number, c: Cuatri) => anio * 5 + (c === 1 ? 1 : 3);
export const ordenTurno = (anio: number, t: TurnoExamen) => anio * 5 + K_TURNO[t];
export const ordenInicio = (e: Pick<Escenario, 'inicio'>) => ordenCuatri(e.inicio.anio, e.inicio.c);
/** Primer momento del escenario: el turno (o los dos turnos) antes del primer cuatrimestre. */
export const ordenDesde = (e: Pick<Escenario, 'inicio'>) => ordenInicio(e) - (e.inicio.c === 1 ? 2 : 1);
export const inicioCursada = (c: Cursada) => ordenCuatri(c.anio, c.c);
/** Orden del cuatrimestre en que termina (las anuales terminan en 2C). */
export const finCursada = (c: Cursada) => ordenCuatri(c.anio, c.modalidad === 'anual' ? 2 : c.c);

const NOMBRE_K = ['Turno de febrero', '1° cuatrimestre', 'Turno de julio', '2° cuatrimestre', 'Turno de diciembre'];
const CORTO_K = ['Feb', '1C', 'Jul', '2C', 'Dic'];
export const etiquetaOrden = (o: number) => `${NOMBRE_K[o % 5]} ${Math.floor(o / 5)}`;
export const etiquetaCorta = (o: number) => `${CORTO_K[o % 5]} ${Math.floor(o / 5)}`;
export const esCuatri = (o: number) => o % 5 === 1 || o % 5 === 3;
export const momentoDeOrden = (o: number): Momento => ({ anio: Math.floor(o / 5), c: o % 5 === 1 ? 1 : 2 });
export const turnoDeOrden = (o: number): { anio: number; turno: TurnoExamen } => ({
  anio: Math.floor(o / 5),
  turno: (['feb', null, 'jul', null, 'dic'] as const)[o % 5]!,
});

/** Primer cuatrimestre a planificar según la fecha: el 2C si todavía no empezó, si no el 1C del año siguiente. */
export function inicioSugerido(hoy: Date): Momento {
  const anio = hoy.getFullYear();
  return hoy.getMonth() < 6 ? { anio, c: 2 } : { anio: anio + 1, c: 1 };
}

// ---------- datos de cada item ----------

/** Modalidades posibles de una materia o espacio electivo. */
export function modalidadesDe(plan: Plan, id: string): Modalidad[] {
  const m = plan.materias.find((x) => x.id === id);
  if (m) return m.modalidades;
  const s = plan.espaciosElectivos.find((x) => x.id === id);
  if (s) return [{ duracion: 'C', horasSemanales: s.horasPlan * 2, horasTotales: s.horasPlan * 32 }];
  return [];
}

const esAnual = (m: Modalidad) => m.duracion === 'anual';

/** Modalidad que corresponde a una cursada: la anual o la cuatrimestral de la materia. */
export function modalidadDe(plan: Plan, c: Pick<Cursada, 'id' | 'modalidad'>): Modalidad | undefined {
  const mods = modalidadesDe(plan, c.id);
  return mods.find((m) => (c.modalidad === 'anual') === esAnual(m));
}

export const horasDe = (plan: Plan, c: Pick<Cursada, 'id' | 'modalidad'>) => modalidadDe(plan, c)?.horasSemanales ?? 0;

/** Modalidad por defecto para planificar `id` (la primera del plan). */
export const modalidadPorDefecto = (plan: Plan, id: string): ModalidadCursada =>
  modalidadesDe(plan, id)[0]?.duracion === 'anual' ? 'anual' : 'C';

/** Materias que se acreditan sin final (PPS: sin carga horaria semanal de cursada). */
export function sinFinal(plan: Plan, id: string): boolean {
  const m = plan.materias.find((x) => x.id === id);
  return !!m && m.modalidades.every((x) => x.horasSemanales == null);
}

/** Si el programa de la materia prevé aprobación directa (promoción, sin final). */
export const promocionable = (plan: Plan, id: string) => !!plan.materias.find((m) => m.id === id)?.aprobacionDirecta;

/** Lo que hay que cursar y aprobar para recibirse: obligatorias (con PPS y PF) y espacios electivos. */
export const requisitosEgreso = (plan: Plan) => [...plan.materias.map((m) => m.id), ...plan.espaciosElectivos.map((s) => s.id)];

// ---------- proyección ----------

/**
 * Electiva concreta que representa cada espacio en la proyección: la asignada (o la que se
 * asigna sola por avance) y, si no hay, una electiva libre de la categoría como comodín
 * (las correlativas de las electivas son las de su categoría).
 */
export function resolverEspacios(plan: Plan, u: EstadoUsuario): Record<string, string> {
  const asig = asignacionElectivas(plan, u);
  const usadas = new Set(Object.values(asig).filter((x): x is string => !!x));
  const res: Record<string, string> = {};
  for (const s of plan.espaciosElectivos) {
    let el = asig[s.id];
    if (!el) {
      el = plan.electivas.find((e) => e.categoria === s.categoria && !usadas.has(e.id))?.id ?? null;
      if (el) usadas.add(el);
    }
    if (el) res[s.id] = el;
  }
  return res;
}

const NIVEL_ESTADO = (e: EstadoMateria | undefined): Nivel =>
  !e ? 0 : e.estado === 'aprobada' || e.estado === 'aprobacionDirecta' ? 3 : e.estado === 'regular' ? 2 : e.estado === 'cursando' ? 1 : 0;

/** Estado proyectado justo antes del momento `hasta` (un orden de la línea de tiempo). */
export function proyectar(plan: Plan, u: EstadoUsuario, esc: Pick<Escenario, 'cursadas' | 'finales'>, hasta: number): EstadoUsuario {
  const espacios = resolverEspacios(plan, u);
  const materias: Record<string, EstadoMateria> = { ...u.materias };
  for (const [id, e] of Object.entries(materias)) if (e.estado === 'cursando') materias[id] = { estado: 'regular' };
  const subir = (id: string, e: EstadoMateria) => {
    const real = espacios[id] ?? id;
    if (NIVEL_ESTADO(materias[real]) < NIVEL_ESTADO(e)) materias[real] = e;
  };
  // En orden cronológico: un final solo cuenta si para ese turno la materia ya está regularizada
  // (si no, ese final no es válido y no aprueba nada).
  const eventos = [
    ...esc.cursadas.map((c) => ({ o: finCursada(c), c, f: null as FinalPlan | null })),
    ...esc.finales.map((f) => ({ o: ordenTurno(f.anio, f.turno), c: null as Cursada | null, f })),
  ]
    .filter((e) => e.o < hasta)
    .sort((a, b) => a.o - b.o);
  for (const e of eventos) {
    if (e.c) {
      subir(e.c.id, e.c.promocion || sinFinal(plan, e.c.id) ? { estado: 'aprobacionDirecta', nota: null, fecha: '' } : { estado: 'regular' });
    } else if (e.f) {
      const real = espacios[e.f.id] ?? e.f.id;
      if (NIVEL_ESTADO(materias[real]) >= 2) subir(e.f.id, { estado: 'aprobada', nota: null, fecha: '' });
    }
  }
  return { ...u, materias, electivasAsignadas: { ...u.electivasAsignadas, ...espacios } };
}

const nivelProyectado = (plan: Plan, u: EstadoUsuario, id: string) => nivelId(plan, u, id);

// ---------- validación ----------

export interface Problema {
  /** Identifica el problema para comparar antes y después de un cambio. */
  clave: string;
  tipo: 'cursada' | 'final';
  id: string;
  mensaje: string;
  faltan?: Faltante[];
}

export function validarEscenario(plan: Plan, u: EstadoUsuario, esc: Escenario): Problema[] {
  const out: Problema[] = [];
  const add = (tipo: Problema['tipo'], id: string, codigo: string, mensaje: string, faltan?: Faltante[]) =>
    out.push({ clave: `${tipo}:${id}:${codigo}`, tipo, id, mensaje, faltan });
  const vistos = new Set<string>();
  const inicio = ordenInicio(esc);

  for (const c of esc.cursadas) {
    const mods = modalidadesDe(plan, c.id);
    if (mods.length === 0) {
      add('cursada', c.id, 'desconocida', 'No es una materia ni un espacio electivo del plan.');
      continue;
    }
    if (vistos.has(c.id)) add('cursada', c.id, 'repetida', 'Está planificada más de una vez.');
    vistos.add(c.id);
    const real = nivelId(plan, u, c.id);
    if (real >= 2) add('cursada', c.id, 'yaRegular', real === 3 ? 'Ya está aprobada.' : 'Ya está regularizada.');
    if (inicioCursada(c) < inicio) add('cursada', c.id, 'antesDelInicio', 'Está antes del inicio del escenario.');
    const mod = modalidadDe(plan, c);
    if (!mod) add('cursada', c.id, 'modalidad', c.modalidad === 'anual' ? 'No se puede cursar anual.' : 'Solo se puede cursar anual.');
    if (c.promocion && !promocionable(plan, c.id)) add('cursada', c.id, 'noPromocionable', 'Su programa no prevé aprobación directa: lleva final.');
    if (c.modalidad === 'anual' && c.c !== 1) add('cursada', c.id, 'anualEn2C', 'Las anuales empiezan en el 1° cuatrimestre.');
    if (mod?.duracion === '1C' && c.c !== 1) add('cursada', c.id, 'soloEn1C', 'Solo se dicta en el 1° cuatrimestre.');
    if (mod?.duracion === '2C' && c.c !== 2) add('cursada', c.id, 'soloEn2C', 'Solo se dicta en el 2° cuatrimestre.');
    if (real < 2) {
      const p = proyectar(plan, u, esc, inicioCursada(c));
      const r = puedeCursar(plan, p, c.id);
      if (r.faltan.length) add('cursada', c.id, 'correlativas', 'No cumple las correlativas para cursar.', r.faltan);
    }
  }

  const finalesVistos = new Set<string>();
  for (const f of esc.finales) {
    if (finalesVistos.has(f.id)) add('final', f.id, 'repetido', 'El final está planificado más de una vez.');
    finalesVistos.add(f.id);
    const o = ordenTurno(f.anio, f.turno);
    if (nivelId(plan, u, f.id) === 3) {
      add('final', f.id, 'yaAprobada', 'Ya está aprobada.');
      continue;
    }
    if (o < ordenDesde(esc)) add('final', f.id, 'antesDelInicio', 'Está antes del inicio del escenario.');
    const cur = esc.cursadas.find((c) => c.id === f.id);
    if (cur?.promocion) add('final', f.id, 'promocion', 'La cursada está marcada con promoción: no necesita final.');
    if (sinFinal(plan, f.id)) add('final', f.id, 'sinFinal', 'Se acredita sin final.');
    const p = proyectar(plan, u, esc, o);
    if (nivelProyectado(plan, p, f.id) < 2) {
      add('final', f.id, 'noRegular', 'Para ese turno todavía no la tenés regularizada.');
      continue;
    }
    const r = puedeRendir(plan, p, f.id);
    if (r.faltan.length) add('final', f.id, 'correlativas', 'No cumple las correlativas para rendir.', r.faltan);
  }
  return out;
}

/** Problemas nuevos de `despues` respecto de `antes` (para avisar qué rompió un cambio). */
export const problemasNuevos = (antes: Problema[], despues: Problema[]) => {
  const k = new Set(antes.map((p) => p.clave));
  return despues.filter((p) => !k.has(p.clave));
};

// ---------- dónde se puede ubicar cada cosa ----------

export interface Ubicacion {
  ok: boolean;
  /** Por qué no se puede (aparte de las correlativas). */
  motivo?: string;
  faltan: Faltante[];
}

/** Modalidad con la que queda una cursada al ubicarla en `c` (una flexible anual pasa a cuatrimestral en 2C). */
export function modalidadAlUbicar(plan: Plan, esc: Pick<Escenario, 'cursadas'>, id: string, c: Cuatri): ModalidadCursada {
  const previa = esc.cursadas.find((x) => x.id === id);
  const m = previa?.modalidad ?? modalidadPorDefecto(plan, id);
  return m === 'anual' && c === 2 && modalidadesDe(plan, id).length > 1 ? 'C' : m;
}

/** ¿Se puede cursar `id` empezando en el cuatrimestre `o`, con el resto del escenario como está? */
export function ubicacionCursada(plan: Plan, u: EstadoUsuario, esc: Escenario, id: string, o: number): Ubicacion {
  if (!esCuatri(o)) return { ok: false, motivo: 'Las cursadas van en un cuatrimestre.', faltan: [] };
  if (o < ordenInicio(esc)) return { ok: false, motivo: 'Está antes del inicio del escenario.', faltan: [] };
  const { c } = momentoDeOrden(o);
  const modalidad = modalidadAlUbicar(plan, esc, id, c);
  const mod = modalidadDe(plan, { id, modalidad });
  if (modalidad === 'anual' && c === 2) return { ok: false, motivo: 'Las anuales empiezan en el 1° cuatrimestre.', faltan: [] };
  if (mod?.duracion === '1C' && c !== 1) return { ok: false, motivo: 'Solo se dicta en el 1° cuatrimestre.', faltan: [] };
  if (mod?.duracion === '2C' && c !== 2) return { ok: false, motivo: 'Solo se dicta en el 2° cuatrimestre.', faltan: [] };
  const resto = { cursadas: esc.cursadas.filter((x) => x.id !== id), finales: esc.finales };
  const r = puedeCursar(plan, proyectar(plan, u, resto, o), id);
  return { ok: r.faltan.length === 0, faltan: r.faltan };
}

/** ¿Se puede rendir el final de `id` en el turno `o`? */
export function ubicacionFinal(plan: Plan, u: EstadoUsuario, esc: Escenario, id: string, o: number): Ubicacion {
  if (esCuatri(o)) return { ok: false, motivo: 'Los finales van en un turno de examen.', faltan: [] };
  if (o < ordenDesde(esc)) return { ok: false, motivo: 'Está antes del inicio del escenario.', faltan: [] };
  if (sinFinal(plan, id)) return { ok: false, motivo: 'Se acredita sin final.', faltan: [] };
  if (esc.cursadas.find((c) => c.id === id)?.promocion) return { ok: false, motivo: 'Está planificada con promoción: no lleva final.', faltan: [] };
  const resto = { cursadas: esc.cursadas, finales: esc.finales.filter((f) => f.id !== id) };
  const p = proyectar(plan, u, resto, o);
  if (nivelId(plan, p, id) < 2) return { ok: false, motivo: 'Para ese turno todavía no la tenés regularizada.', faltan: [] };
  const r = puedeRendir(plan, p, id);
  return { ok: r.faltan.length === 0, faltan: r.faltan };
}

/** Primer cuatrimestre del escenario en que se puede empezar a cursar `id` (null si no se habilita). */
export function primerCuatriPosible(plan: Plan, u: EstadoUsuario, esc: Escenario, id: string, anios = 15): number | null {
  const ini = ordenInicio(esc);
  for (let o = ini; o < ini + anios * 5; o++) if (esCuatri(o) && ubicacionCursada(plan, u, esc, id, o).ok) return o;
  return null;
}

/** Primer turno en que se puede rendir el final de `id` (null si no se habilita). */
export function primerTurnoPosible(plan: Plan, u: EstadoUsuario, esc: Escenario, id: string, anios = 15): number | null {
  const ini = ordenDesde(esc);
  for (let o = ini; o < ini + anios * 5; o++) if (!esCuatri(o) && ubicacionFinal(plan, u, esc, id, o).ok) return o;
  return null;
}

// ---------- carga, egreso y resumen ----------

export interface CargaCuatri {
  orden: number;
  horas: number;
  /** Cursadas que ocupan ese cuatrimestre (las anuales aparecen en 1C y 2C). */
  cursadas: Cursada[];
}

export function cargaPorCuatri(plan: Plan, esc: Escenario): Map<number, CargaCuatri> {
  const res = new Map<number, CargaCuatri>();
  for (const c of esc.cursadas) {
    for (let o = inicioCursada(c); o <= finCursada(c); o += 2) {
      const x = res.get(o) ?? { orden: o, horas: 0, cursadas: [] };
      x.horas += horasDe(plan, c);
      x.cursadas.push(c);
      res.set(o, x);
    }
  }
  return res;
}

export interface Egreso {
  completo: boolean;
  /** Orden del último paso que completa la carrera (null si ya estaba completa o no se completa). */
  orden: number | null;
  /** Requisitos que no quedan aprobados con este escenario. */
  faltan: string[];
}

export function egreso(plan: Plan, u: EstadoUsuario, esc: Escenario): Egreso {
  const fin = proyectar(plan, u, esc, Infinity);
  const faltan = requisitosEgreso(plan).filter((id) => nivelId(plan, fin, id) < 3);
  if (faltan.length) return { completo: false, orden: null, faltan };
  const pasos = [
    ...esc.cursadas.filter((c) => c.promocion || sinFinal(plan, c.id)).map(finCursada),
    ...esc.finales.map((f) => ordenTurno(f.anio, f.turno)),
  ];
  return { completo: true, orden: pasos.length ? Math.max(...pasos) : null, faltan: [] };
}

export interface Resumen {
  egreso: Egreso;
  cuatrimestres: number;
  cargaMaxima: number;
  cargaPromedio: number;
  materias: number;
  finales: number;
  problemas: number;
}

export function resumir(plan: Plan, u: EstadoUsuario, esc: Escenario): Resumen {
  const carga = [...cargaPorCuatri(plan, esc).values()];
  const horas = carga.map((c) => c.horas);
  return {
    egreso: egreso(plan, u, esc),
    cuatrimestres: carga.length,
    cargaMaxima: horas.length ? Math.max(...horas) : 0,
    cargaPromedio: horas.length ? horas.reduce((a, b) => a + b, 0) / horas.length : 0,
    materias: esc.cursadas.length,
    finales: esc.finales.length,
    problemas: validarEscenario(plan, u, esc).length,
  };
}

/** Lo que todavía no está planificado: cursadas pendientes y finales pendientes. */
export function pendientes(plan: Plan, u: EstadoUsuario, esc: Escenario): { cursar: string[]; rendir: string[] } {
  const planeadas = new Set(esc.cursadas.map((c) => c.id));
  const conFinal = new Set(esc.finales.map((f) => f.id));
  const cursar = requisitosEgreso(plan).filter((id) => nivelId(plan, u, id) < 1 && !planeadas.has(id));
  const fin = proyectar(plan, u, esc, Infinity);
  const rendir = requisitosEgreso(plan).filter(
    (id) => nivelId(plan, fin, id) === 2 && !conFinal.has(id) && !sinFinal(plan, id),
  );
  return { cursar, rendir };
}

// ---------- sugerir plan ----------

export interface OpcionesSugerir {
  inicio: Momento;
  /** Máximo de materias por cuatrimestre (las anuales cuentan en los dos). */
  maxMaterias: number | null;
  /** Máximo de horas semanales por cuatrimestre. */
  maxHoras: number | null;
  /** Cómo cursar las materias que pueden ser cuatrimestrales o anuales. */
  modalidadFlexibles: ModalidadCursada;
  maxFinalesPorTurno: number | null;
  /** Planificar con promoción (sin final) las materias cuyo programa prevé aprobación directa. */
  promocionar?: boolean;
  /** Corte de seguridad. */
  maxAnios?: number;
}

/**
 * Cuántas materias dependen en cadena de cada una (camino más largo hacia adelante).
 * Se cursan primero las que abren las cadenas más largas: así se acorta la carrera.
 */
export function alturas(plan: Plan): Map<string, number> {
  const ids = requisitosEgreso(plan);
  const dependientes = new Map<string, Set<string>>(ids.map((id) => [id, new Set()]));
  for (const t of ids) {
    const c = correlativasDe(plan, t);
    const reqs = new Set([...c.cursar.cursadas, ...c.cursar.aprobadas, ...c.rendir.cursadas, ...c.rendir.aprobadas]);
    if (c.rendir.todasLasPrevias || c.cursar.todasLasPrevias) previasDe(plan, t).forEach((x) => reqs.add(x));
    for (const r of reqs) dependientes.get(r)?.add(t);
  }
  const memo = new Map<string, number>();
  const altura = (id: string, camino = new Set<string>()): number => {
    if (memo.has(id)) return memo.get(id)!;
    if (camino.has(id)) return 0;
    camino.add(id);
    let h = 0;
    for (const d of dependientes.get(id) ?? []) h = Math.max(h, 1 + altura(d, camino));
    camino.delete(id);
    memo.set(id, h);
    return h;
  };
  ids.forEach((id) => altura(id));
  return memo;
}

/**
 * Camino crítico en cuatrimestres: lo que tarda, como mínimo, la cadena de cursadas que
 * empieza en cada materia (anual = 2, cuatrimestral = 1). Solo cuentan las correlativas
 * para cursar; las de rendir agregan un turno de examen, no un cuatrimestre.
 */
export function caminoCritico(plan: Plan): Map<string, number> {
  const ids = requisitosEgreso(plan);
  const deps = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const t of ids) {
    const c = correlativasDe(plan, t).cursar;
    const reqs = new Set([...c.cursadas, ...c.aprobadas, ...(c.todasLasPrevias ? previasDe(plan, t) : [])]);
    for (const r of reqs) deps.get(r)?.push(t);
  }
  const dur = (id: string) => (modalidadPorDefecto(plan, id) === 'anual' && modalidadesDe(plan, id).length === 1 ? 2 : 1);
  const memo = new Map<string, number>();
  const t = (id: string): number => {
    if (memo.has(id)) return memo.get(id)!;
    memo.set(id, dur(id)); // corta ciclos (no debería haber)
    const v = dur(id) + Math.max(0, ...(deps.get(id) ?? []).map(t));
    memo.set(id, v);
    return v;
  };
  ids.forEach(t);
  return memo;
}

/**
 * Arma un plan respetando correlativas, materias anuales y los límites por cuatrimestre.
 * Cuatrimestre a cuatrimestre, cursa todo lo habilitado (priorizando las cadenas más largas)
 * y en cada turno rinde los finales habilitados.
 */
export function sugerirPlan(plan: Plan, u: EstadoUsuario, op: OpcionesSugerir): Pick<Escenario, 'inicio' | 'cursadas' | 'finales'> {
  const crit = caminoCritico(plan);
  const alt = alturas(plan);
  const anio = (id: string) => plan.materias.find((m) => m.id === id)?.anioFRBA ?? plan.espaciosElectivos.find((s) => s.id === id)?.anioFRBA ?? 9;
  const prioridad = (a: string, b: string) =>
    (crit.get(b) ?? 0) - (crit.get(a) ?? 0) || (alt.get(b) ?? 0) - (alt.get(a) ?? 0) || anio(a) - anio(b);
  const esc: Pick<Escenario, 'inicio' | 'cursadas' | 'finales'> = { inicio: op.inicio, cursadas: [], finales: [] };
  const reqs = requisitosEgreso(plan);
  const porCursar = new Set(reqs.filter((id) => nivelId(plan, u, id) < 1));
  const inicio = ordenCuatri(op.inicio.anio, op.inicio.c);
  const fin = inicio + 5 * (op.maxAnios ?? 12);
  // Turnos antes del primer cuatrimestre (ej.: diciembre y febrero antes de un 1C): para lo que ya está regular.
  const desde = ordenDesde(esc);

  for (let o = desde; o <= fin; o++) {
    const proy = proyectar(plan, u, esc, o);
    if (reqs.every((id) => nivelId(plan, proy, id) === 3) && porCursar.size === 0) break;
    if (esCuatri(o)) {
      if (o < inicio) continue;
      const m = momentoDeOrden(o);
      // Lo que ya ocupa este cuatrimestre (anuales que empezaron en 1C).
      const ocupadas = esc.cursadas.filter((c) => inicioCursada(c) < o && finCursada(c) >= o);
      // La PPS (sin carga horaria) no cuenta como materia del cuatrimestre.
      const cuentaMateria = (c: Cursada) => (horasDe(plan, c) > 0 ? 1 : 0);
      let n = ocupadas.reduce((a, c) => a + cuentaMateria(c), 0);
      let h = ocupadas.reduce((a, c) => a + horasDe(plan, c), 0);
      const candidatas = [...porCursar].filter((id) => puedeCursar(plan, proy, id).ok).sort(prioridad);
      for (const id of candidatas) {
        const mods = modalidadesDe(plan, id);
        let modalidad: ModalidadCursada = mods.length > 1 ? op.modalidadFlexibles : modalidadPorDefecto(plan, id);
        if (modalidad === 'anual' && m.c === 2) {
          if (mods.length > 1) modalidad = 'C';
          else continue;
        }
        const mod = modalidadDe(plan, { id, modalidad });
        if (mod?.duracion === '1C' && m.c !== 1) continue;
        if (mod?.duracion === '2C' && m.c !== 2) continue;
        const horas = mod?.horasSemanales ?? 0;
        const cuenta = horas > 0 ? 1 : 0; // la PPS no suma carga
        if (op.maxMaterias != null && n + cuenta > op.maxMaterias) continue;
        if (op.maxHoras != null && h + horas > op.maxHoras && cuenta) continue;
        if (modalidad === 'anual') {
          // También tiene que entrar en el 2C del mismo año.
          const o2 = o + 2;
          const en2 = esc.cursadas.filter((c) => inicioCursada(c) <= o2 && finCursada(c) >= o2);
          if (op.maxMaterias != null && en2.reduce((a, c) => a + cuentaMateria(c), 0) + cuenta > op.maxMaterias) continue;
          if (op.maxHoras != null && en2.reduce((a, c) => a + horasDe(plan, c), 0) + horas > op.maxHoras && cuenta) continue;
        }
        esc.cursadas.push({ id, anio: m.anio, c: m.c, modalidad, ...(op.promocionar && promocionable(plan, id) ? { promocion: true } : {}) });
        porCursar.delete(id);
        n += cuenta;
        h += horas;
      }
    } else {
      const t = turnoDeOrden(o);
      const yaRendidos = new Set(esc.finales.map((f) => f.id));
      const candidatos = reqs
        .filter((id) => !yaRendidos.has(id) && !sinFinal(plan, id) && puedeRendir(plan, proy, id).ok)
        .sort(prioridad);
      const tope = op.maxFinalesPorTurno ?? Infinity;
      for (const id of candidatos.slice(0, tope)) esc.finales.push({ id, anio: t.anio, turno: t.turno });
    }
  }
  return esc;
}
