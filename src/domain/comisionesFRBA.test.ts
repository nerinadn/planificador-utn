import { describe, expect, it } from 'vitest';
import { HORAS_MODULO, bloquesDeModulos, comisionesDeFRBA, horarioSabadoDeNota } from './comisionesFRBA';
import { aHora, generarCombinaciones, normalizarHorarios, opcionesPorDefecto, validarHorarios } from './horarios';
import datos from '../data/horarios-2026.json';

const franja = (b: { dia: string; inicio: number; fin: number }) => `${b.dia} ${aHora(b.inicio)}–${aHora(b.fin)}`;

describe('módulos de FRBA', () => {
  it('siguen la tabla de horas cátedra 2026', () => {
    expect(HORAS_MODULO.mañana[0]!.map(aHora)).toEqual(['07:45', '08:30']);
    expect(HORAS_MODULO.tarde[0]!.map(aHora)).toEqual(['13:30', '14:15']);
    expect(HORAS_MODULO.noche[5]!.map(aHora)).toEqual(['22:15', '23:00']);
    expect(HORAS_MODULO.noche[6]).toBeNull();
    for (const t of ['mañana', 'tarde', 'noche'] as const)
      for (const m of HORAS_MODULO[t]) if (m) expect(m[1] - m[0]).toBe(45);
  });

  it('une módulos consecutivos (con el recreo) y separa los que no lo son', () => {
    expect(bloquesDeModulos('noche', { lu: [0, 1, 2, 3, 4, 5] })!.map(franja)).toEqual(['lu 18:15–23:00']);
    expect(bloquesDeModulos('mañana', { ma: [0, 1], ju: [4, 5, 6] })!.map(franja)).toEqual(['ma 07:45–09:15', 'ju 11:00–13:15']);
    expect(bloquesDeModulos('tarde', { mi: [5, 0, 1] })!.map(franja)).toEqual(['mi 13:30–15:00', 'mi 17:30–18:15']);
    expect(bloquesDeModulos('noche', { vi: [5, 6] })).toBeNull();
  });

  it('usa el horario de los sábados que aclara la nota', () => {
    expect(horarioSabadoDeNota('SABADOS DE 7,45 A 14,15')).toEqual([465, 855]);
    expect(horarioSabadoDeNota('SABADOS MAÑANA DE 7,45HS A 14,00HS')).toEqual([465, 840]);
    expect(horarioSabadoDeNota('SABADOS 12,45 a 18,15 HS')).toEqual([765, 1095]);
    expect(horarioSabadoDeNota('SABADOS TARDE 0-1 (*)')).toBeNull();
    expect(bloquesDeModulos('noche', { sa: [0, 1, 2, 3, 4, 5, 6] }, 'SABADOS 12,45 a 18,15 HS')!.map(franja)).toEqual(['sa 12:45–18:15']);
  });
});

describe('comisiones precargadas de FRBA 2026', () => {
  const materias = datos.materias as unknown as Record<string, Parameters<typeof comisionesDeFRBA>[1]>;

  it('convierte casi todas las filas, con ids únicos y válidas para el estado', () => {
    let filas = 0;
    const todas = Object.entries(materias).flatMap(([id, f]) => {
      filas += f.length;
      return comisionesDeFRBA(id, f, 'FRBA 2026');
    });
    expect(todas.length).toBeGreaterThan(filas * 0.97);
    expect(new Set(todas.map((c) => c.id)).size).toBe(todas.length);
    const ids = new Set(Object.keys(materias));
    expect(validarHorarios({ ...normalizarHorarios(undefined), comisiones: todas }, ids)).toEqual([]);
  });

  it('LED K1001 es lunes de 7:45 a 10:00 en Campus', () => {
    const c = comisionesDeFRBA('led', materias.led, 'FRBA 2026').find((x) => x.codigo === 'K1001')!;
    expect(c).toMatchObject({ sede: 'Campus', turno: 'mañana', origen: 'FRBA 2026' });
    expect(c.bloques.map(franja)).toEqual(['lu 07:45–10:00']);
  });

  it('se filtran por turno y sede', () => {
    const coms = comisionesDeFRBA('led', materias.led, 'FRBA 2026');
    const r = generarCombinaciones(['led'], coms, [], { ...opcionesPorDefecto(), turnos: ['noche'], sedes: ['Campus'] });
    expect(r.combinaciones.length).toBeGreaterThan(0);
    expect(r.combinaciones.every((x) => x.comisiones[0].turno === 'noche' && x.comisiones[0].sede === 'Campus')).toBe(true);
    expect(r.combinaciones).toHaveLength(2);
  });
});

describe('opciones guardadas con versiones anteriores', () => {
  it('el turno preferido pasa a la lista de turnos', () => {
    const h = normalizarHorarios({ opciones: { turnoPreferido: 'tarde' } as never });
    expect(h.opciones.turnos).toEqual(['tarde']);
    expect(h.opciones.sedes).toEqual([]);
    expect('turnoPreferido' in h.opciones).toBe(false);
  });
});
