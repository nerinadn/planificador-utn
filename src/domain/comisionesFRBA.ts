/**
 * Convierte los horarios publicados por FRBA (grilla de módulos por día) en comisiones del combinador.
 * Puro: recibe las filas del JSON de referencia y devuelve comisiones con horas en minutos.
 */
import type { Bloque, Comision, Dia, Sede, Turno } from './horarios';

/**
 * Hora de inicio y fin de cada módulo (hora cátedra de 45 min) por turno, en minutos desde las 00:00.
 * Fuente: tabla "Horas cátedra" del Ciclo Lectivo 2026 publicada por FRBA en las páginas de horarios
 * de sus departamentos (Mecánica, Química, Electrónica; es la misma para toda la facultad).
 * Entre los módulos 2 y 3 hay 15 min de recreo. El turno noche no tiene módulo 6.
 */
export const HORAS_MODULO: Record<Turno, ([number, number] | null)[]> = {
  mañana: [
    [465, 510], // 07:45–08:30
    [510, 555],
    [555, 600], // –10:00
    [615, 660], // 10:15–
    [660, 705],
    [705, 750],
    [750, 795], // 12:30–13:15
  ],
  tarde: [
    [810, 855], // 13:30–14:15
    [855, 900],
    [900, 945], // –15:45
    [960, 1005], // 16:00–
    [1005, 1050],
    [1050, 1095],
    [1095, 1140], // 18:15–19:00
  ],
  noche: [
    [1095, 1140], // 18:15–19:00
    [1140, 1185],
    [1185, 1230], // –20:30
    [1245, 1290], // 20:45–
    [1290, 1335],
    [1335, 1380], // 22:15–23:00
    null,
  ],
};

/** Fila del JSON de horarios de referencia (scripts/horarios_frba.py). */
export interface FilaFRBA {
  comision: string;
  turno: string | null;
  sede: string | null;
  dias: Record<string, number[]> | null;
  nota?: string;
  plan2008?: boolean;
}

const SEDES_OK: Sede[] = ['Medrano', 'Campus', 'Medrano/Campus', 'Virtual'];
const TURNOS_OK: Turno[] = ['mañana', 'tarde', 'noche'];

/** "SABADOS DE 7,45 A 14,15" → [465, 855]. Solo si la nota habla del sábado y da las dos horas. */
export function horarioSabadoDeNota(nota: string | undefined): [number, number] | null {
  if (!nota || !/S.BADO/i.test(nota)) return null;
  const m = /(\d{1,2})[,.:](\d{2})\s*(?:HS)?\s*(?:A|a|-)\s*(?:LAS\s*)?(\d{1,2})[,.:](\d{2})/i.exec(nota);
  if (!m) return null;
  const ini = Number(m[1]) * 60 + Number(m[2]);
  const fin = Number(m[3]) * 60 + Number(m[4]);
  return fin > ini ? [ini, fin] : null;
}

/**
 * Bloques de una fila: módulos consecutivos del mismo día forman una sola franja (incluye el recreo).
 * Devuelve null si algún módulo no existe en ese turno.
 */
export function bloquesDeModulos(turno: Turno, dias: Record<string, number[]>, nota?: string): Bloque[] | null {
  const res: Bloque[] = [];
  for (const [dia, mods] of Object.entries(dias)) {
    const sabado = dia === 'sa' ? horarioSabadoDeNota(nota) : null;
    if (sabado) {
      res.push({ dia: dia as Dia, inicio: sabado[0], fin: sabado[1] });
      continue;
    }
    const orden = [...mods].sort((a, b) => a - b);
    let grupo: number[] = [];
    const cerrar = (): boolean => {
      if (!grupo.length) return true;
      const a = HORAS_MODULO[turno][grupo[0]];
      const b = HORAS_MODULO[turno][grupo[grupo.length - 1]];
      if (!a || !b) return false;
      res.push({ dia: dia as Dia, inicio: a[0], fin: b[1] });
      grupo = [];
      return true;
    };
    for (const m of orden) {
      if (grupo.length && m !== grupo[grupo.length - 1] + 1 && !cerrar()) return null;
      grupo.push(m);
    }
    if (!cerrar()) return null;
  }
  return res;
}

/**
 * Comisiones listas para el combinador a partir de las filas de FRBA de una materia.
 * Se omiten las filas sin turno, sede o días, o con módulos que no existen en su turno.
 */
export function comisionesDeFRBA(materiaId: string, filas: FilaFRBA[], origen: string): Comision[] {
  const out: Comision[] = [];
  const usados = new Set<string>();
  for (const f of filas) {
    const turno = f.turno as Turno;
    const sede = f.sede as Sede;
    if (!TURNOS_OK.includes(turno) || !SEDES_OK.includes(sede) || !f.dias || !Object.keys(f.dias).length) continue;
    const bloques = bloquesDeModulos(turno, f.dias, f.nota);
    if (!bloques) continue;
    let id = `frba-${materiaId}-${f.comision}`;
    for (let i = 2; usados.has(id); i++) id = `frba-${materiaId}-${f.comision}-${i}`;
    usados.add(id);
    const notas = [f.plan2008 ? 'plan 2008' : '', f.nota ?? ''].filter(Boolean).join(' · ');
    out.push({ id, materiaId, codigo: f.comision, bloques, turno, sede, origen, ...(notas ? { nota: notas } : {}) });
  }
  return out;
}
