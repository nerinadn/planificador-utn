import {
  asignacionElectivas,
  correlativasDe,
  nivelDe,
  type EstadoUsuario,
  type Nivel,
} from './estado';
import type { Plan, Requisitos } from './types';

/** Lo que falta para cumplir una correlativa. */
export interface Faltante {
  id: string;
  requerido: 'cursada' | 'aprobada';
}

export type Motivo = 'cursando' | 'yaRegular' | 'yaAprobada' | 'noRegular';

export interface Resultado {
  ok: boolean;
  /** Correlativas no cumplidas. */
  faltan: Faltante[];
  /** Por qué no aplica la acción por el estado de la propia materia (si corresponde). */
  motivo?: Motivo;
}

export interface OpcionesCursar {
  /**
   * Cuenta lo que estoy cursando ahora como si ya estuviera regularizado.
   * Sirve para responder "¿qué puedo cursar el próximo cuatrimestre?".
   */
  cursandoCuentaComoRegular?: boolean;
}

/** Nivel de cualquier id: materia, electiva concreta o espacio electivo. */
export function nivelId(plan: Plan, u: EstadoUsuario, id: string, asig = asignacionElectivas(plan, u)): Nivel {
  if (id in asig) {
    const el = asig[id];
    return el ? nivelDe(u, el) : 0;
  }
  return nivelDe(u, id);
}

const ID_PPS = 'pps';

/** Todas las asignaturas que exige "todas las previas" (para `id`): obligatorias y espacios electivos, sin PPS. */
export function previasDe(plan: Plan, id: string): string[] {
  return [
    ...plan.materias.filter((m) => m.id !== id && m.id !== ID_PPS).map((m) => m.id),
    ...plan.espaciosElectivos.map((s) => s.id),
  ];
}

function evaluar(
  plan: Plan,
  u: EstadoUsuario,
  idOrigen: string,
  r: Requisitos,
  minCursada: Nivel,
  minAprobada: Nivel,
): Faltante[] {
  const asig = asignacionElectivas(plan, u);
  const faltan: Faltante[] = [];
  for (const id of r.cursadas) {
    if (nivelId(plan, u, id, asig) < minCursada) faltan.push({ id, requerido: minCursada === 3 ? 'aprobada' : 'cursada' });
  }
  for (const id of r.aprobadas) {
    if (nivelId(plan, u, id, asig) < minAprobada) faltan.push({ id, requerido: 'aprobada' });
  }
  if (r.todasLasPrevias) {
    for (const id of previasDe(plan, idOrigen)) {
      if (nivelId(plan, u, id, asig) < 3) faltan.push({ id, requerido: 'aprobada' });
    }
  }
  return faltan;
}

/** ¿Puedo inscribirme a cursar `id` (materia, electiva o espacio electivo)? */
export function puedeCursar(plan: Plan, u: EstadoUsuario, id: string, opts: OpcionesCursar = {}): Resultado {
  const nivel = nivelId(plan, u, id);
  const motivo: Motivo | undefined =
    nivel === 3 ? 'yaAprobada' : nivel === 2 ? 'yaRegular' : nivel === 1 ? 'cursando' : undefined;
  const minCursada: Nivel = opts.cursandoCuentaComoRegular ? 1 : 2;
  const faltan = evaluar(plan, u, id, correlativasDe(plan, id).cursar, minCursada, 3);
  return { ok: !motivo && faltan.length === 0, faltan, motivo };
}

/**
 * ¿Puedo rendir el final de `id`? Requiere tenerla regularizada y, salvo `literal`,
 * todas sus correlativas aprobadas (cursadas y aprobadas).
 */
export function puedeRendir(plan: Plan, u: EstadoUsuario, id: string): Resultado {
  const nivel = nivelId(plan, u, id);
  const r = correlativasDe(plan, id).rendir;
  const faltan = r.literal ? evaluar(plan, u, id, r, 2, 3) : evaluar(plan, u, id, r, 3, 3);
  const motivo: Motivo | undefined = nivel === 3 ? 'yaAprobada' : nivel < 2 ? 'noRegular' : undefined;
  return { ok: !motivo && faltan.length === 0, faltan, motivo };
}

export interface Disponibles {
  materias: string[];
  /** Espacios electivos libres que ya se pueden cursar. */
  espacios: string[];
  /** Electivas concretas que se pueden cursar (y que todavía no se cursaron). */
  electivas: string[];
}

/** Qué puedo cursar (por defecto, el próximo cuatrimestre: lo que curso ahora cuenta como regularizado). */
export function disponiblesParaCursar(
  plan: Plan,
  u: EstadoUsuario,
  opts: OpcionesCursar = { cursandoCuentaComoRegular: true },
): Disponibles {
  const ok = (id: string) => puedeCursar(plan, u, id, opts).ok;
  return {
    materias: plan.materias.map((m) => m.id).filter(ok),
    espacios: plan.espaciosElectivos.map((s) => s.id).filter(ok),
    electivas: plan.electivas.map((e) => e.id).filter(ok),
  };
}

/** Finales que puedo rendir ahora (materias y electivas concretas). */
export function finalesDisponibles(plan: Plan, u: EstadoUsuario): string[] {
  return [...plan.materias, ...plan.electivas].map((m) => m.id).filter((id) => puedeRendir(plan, u, id).ok);
}

/**
 * Todo lo que bloquea cursar (o rendir) `id`, incluyendo lo que bloquea a sus correlativas
 * faltantes, recursivamente. Devuelve un Faltante por id, con el requisito más exigente.
 */
export function bloqueosTransitivos(
  plan: Plan,
  u: EstadoUsuario,
  id: string,
  accion: 'cursar' | 'rendir' = 'cursar',
): Faltante[] {
  const res = new Map<string, Faltante>();
  const visitar = (f: Faltante) => {
    const previo = res.get(f.id);
    if (previo && (previo.requerido === 'aprobada' || f.requerido === 'cursada')) return;
    res.set(f.id, f);
    const directos = [
      ...puedeCursar(plan, u, f.id).faltan,
      ...(f.requerido === 'aprobada' && nivelId(plan, u, f.id) < 3 ? puedeRendir(plan, u, f.id).faltan : []),
    ];
    directos.forEach(visitar);
  };
  const raiz = accion === 'cursar' ? puedeCursar(plan, u, id) : puedeRendir(plan, u, id);
  raiz.faltan.forEach(visitar);
  return [...res.values()];
}

export interface Dependiente {
  id: string;
  /** Para qué la necesita y en qué grado. */
  para: 'cursar' | 'rendir';
  requerido: 'cursada' | 'aprobada';
}

/**
 * Qué materias y espacios electivos tienen a `id` como correlativa directa (independiente del estado).
 * No incluye a Proyecto Final por "todas las previas" para no ensuciar el resaltado.
 */
export function desbloquea(plan: Plan, id: string): Dependiente[] {
  const res: Dependiente[] = [];
  const cursables = [
    ...plan.materias.map((m) => ({ id: m.id, c: m.correlativas })),
    ...plan.espaciosElectivos.map((s) => ({ id: s.id, c: plan.categoriasElectivas[s.categoria].correlativas })),
  ];
  for (const { id: dep, c } of cursables) {
    if (c.cursar.cursadas.includes(id)) res.push({ id: dep, para: 'cursar', requerido: 'cursada' });
    else if (c.cursar.aprobadas.includes(id)) res.push({ id: dep, para: 'cursar', requerido: 'aprobada' });
    else if (c.rendir.cursadas.includes(id) || c.rendir.aprobadas.includes(id)) {
      res.push({ id: dep, para: 'rendir', requerido: c.rendir.literal && c.rendir.cursadas.includes(id) ? 'cursada' : 'aprobada' });
    }
  }
  return res;
}

/**
 * Todas las correlativas para cursar `id`, directas e indirectas (independiente del estado).
 * Sirve para resaltar la "ascendencia" en el mapa.
 */
export function correlativasTransitivas(plan: Plan, id: string): string[] {
  const vistos = new Set<string>();
  const pila = [id];
  while (pila.length) {
    const c = correlativasDe(plan, pila.pop()!).cursar;
    for (const r of [...c.cursadas, ...c.aprobadas]) {
      if (!vistos.has(r)) {
        vistos.add(r);
        pila.push(r);
      }
    }
  }
  return [...vistos];
}

/** Cierre transitivo de desbloquea (ids), útil para resaltar toda la "descendencia" en el mapa. */
export function desbloqueaTransitivo(plan: Plan, id: string): string[] {
  const vistos = new Set<string>();
  const pila = [id];
  while (pila.length) {
    const x = pila.pop()!;
    for (const d of desbloquea(plan, x)) {
      if (!vistos.has(d.id)) {
        vistos.add(d.id);
        pila.push(d.id);
      }
    }
  }
  return [...vistos];
}

/**
 * Qué pasaría a estar disponible para cursar si `id` alcanzara el estado dado
 * (por defecto aprobada). Compara contra la situación actual.
 */
export function nuevasHabilitadas(
  plan: Plan,
  u: EstadoUsuario,
  id: string,
  como: 'regular' | 'aprobada' = 'aprobada',
): string[] {
  const opts = { cursandoCuentaComoRegular: false };
  const antes = disponiblesParaCursar(plan, u, opts);
  const hipotetico: EstadoUsuario = {
    ...u,
    materias: {
      ...u.materias,
      [id]: como === 'aprobada' ? { estado: 'aprobada', nota: 0, fecha: '' } : { estado: 'regular' },
    },
  };
  const despues = disponiblesParaCursar(plan, hipotetico, opts);
  const set = (d: Disponibles) => new Set([...d.materias, ...d.espacios]);
  const a = set(antes);
  return [...set(despues)].filter((x) => !a.has(x) && x !== id);
}
