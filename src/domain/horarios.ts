/**
 * Combinador de horarios (puro, sin UI).
 * Genera todas las combinaciones válidas de comisiones (una por materia) según restricciones,
 * y las ordena: menos días, menos huecos, menos cambios de sede en el mismo día.
 */

export const DIAS = ['lu', 'ma', 'mi', 'ju', 'vi', 'sa'] as const;
export type Dia = (typeof DIAS)[number];
export const NOMBRE_DIA: Record<Dia, string> = { lu: 'Lunes', ma: 'Martes', mi: 'Miércoles', ju: 'Jueves', vi: 'Viernes', sa: 'Sábado' };

export type Turno = 'mañana' | 'tarde' | 'noche';
/** Medrano/Campus: la sede de los encuentros presenciales la define el docente. */
export type Sede = 'Medrano' | 'Campus' | 'Medrano/Campus' | 'Virtual';

/** Franja horaria en minutos desde las 00:00. */
export interface Bloque {
  dia: Dia;
  inicio: number;
  fin: number;
}

export interface Comision {
  id: string;
  /** id de materia o electiva concreta. */
  materiaId: string;
  /** Código de curso (ej. K2051). */
  codigo: string;
  bloques: Bloque[];
  turno: Turno;
  sede: Sede;
  docente?: string;
  /** De dónde salió si no la cargaste a mano (ej. "FRBA 2026"). */
  origen?: string;
  /** Aclaración (ej. "plan 2008" o el horario de los sábados que da el PDF). */
  nota?: string;
}

export type Superposicion = { tipo: 'ninguna' } | { tipo: 'hasta'; minutos: number } | { tipo: 'sinLimite' };

export interface OpcionesCombinador {
  superposicion: Superposicion;
  /** Al menos un día de lunes a viernes sin clases. */
  diaLibre: boolean;
  /** Descartar comisiones con clases los sábados. */
  sinSabados: boolean;
  /** Descartar combinaciones con cambio de sede (Medrano ↔ Campus) en el mismo día. */
  sinCambioSede: boolean;
  /** Turnos permitidos; vacío = todos. */
  turnos: Turno[];
  /** Sedes permitidas; vacío = todas. */
  sedes: Sede[];
  /** materiaId → comisionId fijada. */
  fijadas: Record<string, string>;
  /** Claves de combinaciones descartadas. */
  descartadas: string[];
}

export const opcionesPorDefecto = (): OpcionesCombinador => ({
  superposicion: { tipo: 'ninguna' },
  diaLibre: false,
  sinSabados: false,
  sinCambioSede: false,
  turnos: [],
  sedes: [],
  fijadas: {},
  descartadas: [],
});

export interface Metricas {
  /** Días con al menos una clase. */
  dias: number;
  /** Minutos libres entre clases dentro de un mismo día (suma). */
  huecos: number;
  /** Cambios de sede física (Medrano ↔ Campus) dentro del mismo día. */
  cambiosSede: number;
  /** Minutos totales de superposición entre clases. */
  superposicion: number;
}

export interface Combinacion {
  /** Identifica la combinación: ids de comisión ordenados. */
  clave: string;
  comisiones: Comision[];
  metricas: Metricas;
}

export interface ResultadoCombinador {
  combinaciones: Combinacion[];
  /** Se cortó la búsqueda al llegar al límite. */
  truncado: boolean;
  /** Materias elegidas sin ninguna comisión cargada. */
  sinComisiones: string[];
  /** Materias que se quedaron sin comisiones por los filtros (turno, sede, sábados, bloqueos, fijada). */
  sinOpciones: string[];
}

/** Combinación guardada como favorita (ids de comisión). */
export interface Favorita {
  id: string;
  nombre: string;
  comisiones: string[];
}

/** Lo que el usuario carga en el combinador. Se guarda dentro del estado del usuario. */
export interface EstadoHorarios {
  /** Materias o electivas concretas elegidas para el próximo cuatrimestre. */
  materias: string[];
  comisiones: Comision[];
  /** Franjas en las que no se puede cursar. */
  bloqueos: Bloque[];
  opciones: OpcionesCombinador;
  favoritas: Favorita[];
}

export const horariosVacios = (): EstadoHorarios => ({
  materias: [],
  comisiones: [],
  bloqueos: [],
  opciones: opcionesPorDefecto(),
  favoritas: [],
});

/** Completa campos faltantes (estados guardados con versiones anteriores). */
export function normalizarHorarios(h: Partial<EstadoHorarios> | undefined): EstadoHorarios {
  const v = horariosVacios();
  if (!h) return v;
  const opciones = { ...v.opciones, ...h.opciones };
  // Versiones anteriores guardaban un único turno preferido.
  const viejo = (h.opciones as { turnoPreferido?: Turno | null } | undefined)?.turnoPreferido;
  if (viejo && !h.opciones?.turnos) opciones.turnos = [viejo];
  delete (opciones as { turnoPreferido?: unknown }).turnoPreferido;
  return { ...v, ...h, opciones };
}

export const nuevoId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);

export const TURNOS: Turno[] = ['mañana', 'tarde', 'noche'];
export const SEDES: Sede[] = ['Medrano', 'Campus', 'Medrano/Campus', 'Virtual'];

const esBloque = (b: unknown): b is Bloque => {
  const x = b as Bloque;
  return (
    !!x && (DIAS as readonly string[]).includes(x.dia) && Number.isFinite(x.inicio) && Number.isFinite(x.fin) && x.fin > x.inicio
  );
};

/** Valida la parte de horarios de un estado importado. `ids`: materias y electivas válidas. */
export function validarHorarios(h: unknown, ids: Set<string>): string[] {
  const e: string[] = [];
  if (typeof h !== 'object' || h === null) return ['horarios: no es un objeto'];
  const x = h as Partial<EstadoHorarios>;
  for (const m of x.materias ?? []) if (!ids.has(m)) e.push(`horarios: materia desconocida ${m}`);
  const idsCom = new Set<string>();
  for (const c of x.comisiones ?? []) {
    if (!c || typeof c.id !== 'string') {
      e.push('horarios: comisión sin id');
      continue;
    }
    if (idsCom.has(c.id)) e.push(`horarios: comisión repetida ${c.id}`);
    idsCom.add(c.id);
    if (!ids.has(c.materiaId)) e.push(`horarios: comisión ${c.codigo} de materia desconocida ${c.materiaId}`);
    if (typeof c.codigo !== 'string') e.push(`horarios: comisión ${c.id} sin código`);
    if (!Array.isArray(c.bloques) || !c.bloques.every(esBloque)) e.push(`horarios: comisión ${c.codigo} con horarios inválidos`);
    if (!TURNOS.includes(c.turno)) e.push(`horarios: comisión ${c.codigo} con turno inválido`);
    if (!SEDES.includes(c.sede)) e.push(`horarios: comisión ${c.codigo} con sede inválida`);
  }
  if (x.bloqueos && !(Array.isArray(x.bloqueos) && x.bloqueos.every(esBloque))) e.push('horarios: franjas bloqueadas inválidas');
  const s = x.opciones?.superposicion;
  if (s && !['ninguna', 'hasta', 'sinLimite'].includes(s.tipo)) e.push('horarios: opción de superposición inválida');
  if (s?.tipo === 'hasta' && !(Number.isFinite(s.minutos) && s.minutos >= 0)) e.push('horarios: minutos de superposición inválidos');
  const o = x.opciones as Partial<OpcionesCombinador> | undefined;
  for (const k of ['diaLibre', 'sinSabados', 'sinCambioSede'] as const)
    if (o?.[k] !== undefined && typeof o[k] !== 'boolean') e.push(`horarios: opción ${k} inválida`);
  if (o?.turnos !== undefined && !(Array.isArray(o.turnos) && o.turnos.every((t) => TURNOS.includes(t)))) e.push('horarios: turnos inválidos');
  if (o?.sedes !== undefined && !(Array.isArray(o.sedes) && o.sedes.every((t) => SEDES.includes(t)))) e.push('horarios: sedes inválidas');
  for (const f of x.favoritas ?? []) if (!Array.isArray(f?.comisiones)) e.push('horarios: favorita inválida');
  return e;
}

// ---------- utilidades de tiempo ----------

/** "18:30" → 1110 */
export function aMinutos(hhmm: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return NaN;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 24 || min > 59) return NaN;
  return h * 60 + min;
}

/** 1110 → "18:30" */
export const aHora = (min: number) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/** Turno sugerido según la hora de inicio (editable en la UI). */
export function turnoSugerido(inicio: number): Turno {
  if (inicio < 13 * 60) return 'mañana';
  if (inicio < 18 * 60) return 'tarde';
  return 'noche';
}

/** Minutos de superposición entre dos franjas (0 si no se pisan o son de días distintos). */
export function superposicion(a: Bloque, b: Bloque): number {
  if (a.dia !== b.dia) return 0;
  return Math.max(0, Math.min(a.fin, b.fin) - Math.max(a.inicio, b.inicio));
}

export function validarComision(c: Omit<Comision, 'id'>): string[] {
  const e: string[] = [];
  if (!c.codigo.trim()) e.push('Falta el código de curso.');
  if (c.bloques.length === 0) e.push('Agregá al menos un día y horario.');
  c.bloques.forEach((b, i) => {
    if (!Number.isFinite(b.inicio) || !Number.isFinite(b.fin)) e.push(`Horario ${i + 1}: hora inválida.`);
    else if (b.fin <= b.inicio) e.push(`Horario ${i + 1}: la hora de fin tiene que ser posterior a la de inicio.`);
  });
  for (let i = 0; i < c.bloques.length; i++)
    for (let j = i + 1; j < c.bloques.length; j++)
      if (superposicion(c.bloques[i], c.bloques[j]) > 0) e.push(`Los horarios ${i + 1} y ${j + 1} se pisan.`);
  return e;
}

// ---------- métricas ----------

export function calcularMetricas(comisiones: Comision[]): Metricas {
  const porDia = new Map<Dia, { b: Bloque; sede: Sede }[]>();
  for (const c of comisiones) {
    for (const b of c.bloques) {
      const l = porDia.get(b.dia) ?? [];
      l.push({ b, sede: c.sede });
      porDia.set(b.dia, l);
    }
  }
  let huecos = 0;
  let cambiosSede = 0;
  for (const l of porDia.values()) {
    l.sort((x, y) => x.b.inicio - y.b.inicio);
    let finMax = l[0].b.fin;
    for (let i = 1; i < l.length; i++) {
      if (l[i].b.inicio > finMax) huecos += l[i].b.inicio - finMax;
      finMax = Math.max(finMax, l[i].b.fin);
    }
    // Solo cuentan las sedes conocidas: Virtual no se traslada y Medrano/Campus no se sabe.
    const fisicas = l.map((x) => x.sede).filter((s) => s === 'Medrano' || s === 'Campus');
    for (let i = 1; i < fisicas.length; i++) if (fisicas[i] !== fisicas[i - 1]) cambiosSede++;
  }
  let sup = 0;
  const todos = comisiones.flatMap((c) => c.bloques.map((b) => ({ b, c: c.id })));
  for (let i = 0; i < todos.length; i++)
    for (let j = i + 1; j < todos.length; j++) if (todos[i].c !== todos[j].c) sup += superposicion(todos[i].b, todos[j].b);
  return { dias: porDia.size, huecos, cambiosSede, superposicion: sup };
}

/** Orden: menos días, menos huecos, menos cambios de sede, menos superposición. */
export function compararCombinaciones(a: Combinacion, b: Combinacion): number {
  const x = a.metricas;
  const y = b.metricas;
  return x.dias - y.dias || x.huecos - y.huecos || x.cambiosSede - y.cambiosSede || x.superposicion - y.superposicion || a.clave.localeCompare(b.clave);
}

export const claveDe = (comisiones: Comision[]) => comisiones.map((c) => c.id).sort().join('+');

// ---------- generación ----------

function compatible(nueva: Comision, elegidas: Comision[], sup: Superposicion): boolean {
  if (sup.tipo === 'sinLimite') return true;
  const max = sup.tipo === 'ninguna' ? 0 : sup.minutos;
  for (const c of elegidas)
    for (const a of c.bloques) for (const b of nueva.bloques) if (superposicion(a, b) > max) return false;
  return true;
}

const pisaBloqueo = (c: Comision, bloqueos: Bloque[]) => c.bloques.some((b) => bloqueos.some((x) => superposicion(b, x) > 0));

const DIAS_HABILES: Dia[] = ['lu', 'ma', 'mi', 'ju', 'vi'];

/**
 * Genera todas las combinaciones válidas (una comisión por materia), ordenadas.
 * `limite` corta la búsqueda para no colgar la UI con demasiadas materias/comisiones.
 */
export function generarCombinaciones(
  materias: string[],
  comisiones: Comision[],
  bloqueos: Bloque[],
  opciones: OpcionesCombinador,
  limite = 20000,
): ResultadoCombinador {
  const sinComisiones: string[] = [];
  const sinOpciones: string[] = [];
  const candidatas: { materia: string; opciones: Comision[] }[] = [];

  for (const m of materias) {
    const todas = comisiones.filter((c) => c.materiaId === m);
    if (todas.length === 0) {
      sinComisiones.push(m);
      continue;
    }
    const fijada = opciones.fijadas[m];
    const ok = todas.filter(
      (c) =>
        (!fijada || c.id === fijada) &&
        (!opciones.turnos.length || opciones.turnos.includes(c.turno)) &&
        (!opciones.sedes.length || opciones.sedes.includes(c.sede)) &&
        !(opciones.sinSabados && c.bloques.some((b) => b.dia === 'sa')) &&
        !pisaBloqueo(c, bloqueos),
    );
    if (ok.length === 0) sinOpciones.push(m);
    candidatas.push({ materia: m, opciones: ok });
  }

  const vacio = { combinaciones: [], truncado: false, sinComisiones, sinOpciones };
  if (materias.length === 0 || sinComisiones.length > 0 || sinOpciones.length > 0) return vacio;

  // Primero las materias con menos opciones: poda antes.
  candidatas.sort((a, b) => a.opciones.length - b.opciones.length);
  const descartadas = new Set(opciones.descartadas);
  const out: Combinacion[] = [];
  let truncado = false;
  const elegidas: Comision[] = [];

  const recorrer = (i: number) => {
    if (truncado) return;
    if (i === candidatas.length) {
      if (opciones.diaLibre) {
        const usados = new Set(elegidas.flatMap((c) => c.bloques.map((b) => b.dia)));
        if (DIAS_HABILES.every((d) => usados.has(d))) return;
      }
      const clave = claveDe(elegidas);
      if (descartadas.has(clave)) return;
      const metricas = calcularMetricas(elegidas);
      if (opciones.sinCambioSede && metricas.cambiosSede > 0) return;
      out.push({ clave, comisiones: [...elegidas], metricas });
      if (out.length >= limite) truncado = true;
      return;
    }
    for (const c of candidatas[i].opciones) {
      if (!compatible(c, elegidas, opciones.superposicion)) continue;
      elegidas.push(c);
      recorrer(i + 1);
      elegidas.pop();
    }
  };
  recorrer(0);

  out.sort(compararCombinaciones);
  return { combinaciones: out, truncado, sinComisiones, sinOpciones };
}

// ---------- bloqueos ----------

/** Une franjas bloqueadas contiguas o superpuestas del mismo día. */
export function unirBloqueos(bloques: Bloque[]): Bloque[] {
  const res: Bloque[] = [];
  for (const d of DIAS) {
    const l = bloques.filter((b) => b.dia === d).sort((a, b) => a.inicio - b.inicio);
    for (const b of l) {
      const ult = res[res.length - 1];
      if (ult && ult.dia === d && b.inicio <= ult.fin) ult.fin = Math.max(ult.fin, b.fin);
      else res.push({ dia: d, inicio: b.inicio, fin: b.fin });
    }
  }
  return res;
}

/** Saca de los bloqueos la franja dada (para "desbloquear" celdas). */
export function restarBloqueo(bloques: Bloque[], quitar: Bloque): Bloque[] {
  return bloques.flatMap((b) => {
    if (superposicion(b, quitar) === 0) return [b];
    const partes: Bloque[] = [];
    if (b.inicio < quitar.inicio) partes.push({ dia: b.dia, inicio: b.inicio, fin: quitar.inicio });
    if (b.fin > quitar.fin) partes.push({ dia: b.dia, inicio: quitar.fin, fin: b.fin });
    return partes;
  });
}
