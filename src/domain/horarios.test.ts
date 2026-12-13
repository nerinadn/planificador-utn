import { describe, expect, it } from 'vitest';
import {
  aHora,
  aMinutos,
  calcularMetricas,
  generarCombinaciones,
  opcionesPorDefecto,
  restarBloqueo,
  superposicion,
  turnoSugerido,
  unirBloqueos,
  validarComision,
  validarHorarios,
  normalizarHorarios,
  type Bloque,
  type Comision,
  type Dia,
  type Sede,
  type Turno,
} from './horarios';

const h = aMinutos;
let n = 0;
function com(materiaId: string, codigo: string, franjas: [Dia, string, string][], sede: Sede = 'Medrano', turno?: Turno): Comision {
  const bloques = franjas.map(([dia, i, f]) => ({ dia, inicio: h(i), fin: h(f) }));
  return { id: `c${++n}`, materiaId, codigo, bloques, sede, turno: turno ?? turnoSugerido(bloques[0].inicio) };
}

describe('utilidades de tiempo', () => {
  it('convierte horas y minutos', () => {
    expect(aMinutos('18:30')).toBe(1110);
    expect(aMinutos('8:05')).toBe(485);
    expect(Number.isNaN(aMinutos('25:00'))).toBe(true);
    expect(Number.isNaN(aMinutos('abc'))).toBe(true);
    expect(aHora(1110)).toBe('18:30');
  });

  it('sugiere turno por hora de inicio', () => {
    expect(turnoSugerido(h('08:30'))).toBe('mañana');
    expect(turnoSugerido(h('14:00'))).toBe('tarde');
    expect(turnoSugerido(h('19:00'))).toBe('noche');
  });

  it('mide superposición solo el mismo día', () => {
    const a: Bloque = { dia: 'lu', inicio: h('18:00'), fin: h('20:00') };
    expect(superposicion(a, { dia: 'lu', inicio: h('19:30'), fin: h('21:00') })).toBe(30);
    expect(superposicion(a, { dia: 'lu', inicio: h('20:00'), fin: h('21:00') })).toBe(0);
    expect(superposicion(a, { dia: 'ma', inicio: h('18:00'), fin: h('20:00') })).toBe(0);
  });

  it('valida una comisión', () => {
    expect(validarComision({ materiaId: 'bd', codigo: '', bloques: [], turno: 'noche', sede: 'Medrano' })).toHaveLength(2);
    expect(
      validarComision({ materiaId: 'bd', codigo: 'K3051', bloques: [{ dia: 'lu', inicio: h('20:00'), fin: h('19:00') }], turno: 'noche', sede: 'Medrano' }),
    ).toEqual(['Horario 1: la hora de fin tiene que ser posterior a la de inicio.']);
  });
});

describe('métricas', () => {
  it('cuenta días, huecos y cambios de sede', () => {
    const m = calcularMetricas([
      com('a', 'A', [['lu', '08:00', '10:00']], 'Medrano'),
      com('b', 'B', [['lu', '12:00', '14:00']], 'Campus'),
      com('c', 'C', [['ma', '18:00', '20:00']], 'Medrano'),
    ]);
    expect(m).toEqual({ dias: 2, huecos: 120, cambiosSede: 1, superposicion: 0 });
  });

  it('las clases virtuales no cuentan como cambio de sede', () => {
    const m = calcularMetricas([
      com('a', 'A', [['lu', '08:00', '10:00']], 'Medrano'),
      com('b', 'B', [['lu', '10:00', '12:00']], 'Virtual'),
      com('c', 'C', [['lu', '12:00', '14:00']], 'Medrano'),
    ]);
    expect(m.cambiosSede).toBe(0);
    expect(m.huecos).toBe(0);
  });
});

describe('generarCombinaciones', () => {
  const bd1 = com('bd', 'K3051', [['lu', '19:00', '22:45']]);
  const bd2 = com('bd', 'K3052', [['ma', '19:00', '22:45']]);
  const ds1 = com('ds', 'K3061', [['lu', '19:00', '22:45']]);
  const ds2 = com('ds', 'K3062', [['mi', '19:00', '22:45']]);
  const eco1 = com('eco', 'K3071', [['lu', '08:30', '12:15']], 'Campus');
  const todas = [bd1, bd2, ds1, ds2, eco1];

  it('sin superposición descarta las que se pisan', () => {
    const r = generarCombinaciones(['bd', 'ds'], todas, [], opcionesPorDefecto());
    expect(r.combinaciones.map((c) => c.comisiones.map((x) => x.codigo).sort().join(' '))).toEqual(
      expect.arrayContaining(['K3051 K3062', 'K3052 K3061', 'K3052 K3062']),
    );
    expect(r.combinaciones).toHaveLength(3);
  });

  it('sin límite acepta todas', () => {
    const r = generarCombinaciones(['bd', 'ds'], todas, [], { ...opcionesPorDefecto(), superposicion: { tipo: 'sinLimite' } });
    expect(r.combinaciones).toHaveLength(4);
  });

  it('superposición de hasta N minutos', () => {
    const a = com('x', 'X1', [['ju', '18:00', '20:00']]);
    const b = com('y', 'Y1', [['ju', '19:45', '22:00']]);
    const op = opcionesPorDefecto();
    expect(generarCombinaciones(['x', 'y'], [a, b], [], { ...op, superposicion: { tipo: 'hasta', minutos: 10 } }).combinaciones).toHaveLength(0);
    const ok = generarCombinaciones(['x', 'y'], [a, b], [], { ...op, superposicion: { tipo: 'hasta', minutos: 15 } });
    expect(ok.combinaciones).toHaveLength(1);
    expect(ok.combinaciones[0].metricas.superposicion).toBe(15);
  });

  it('ordena por menos días, después menos huecos', () => {
    const r = generarCombinaciones(['bd', 'ds', 'eco'], todas, [], opcionesPorDefecto());
    // eco1 es el lunes a la mañana: con bd1 o ds1 el lunes quedan 2 días en total.
    const primera = r.combinaciones[0];
    expect(primera.metricas.dias).toBe(2);
    expect(r.combinaciones.at(-1)!.metricas.dias).toBe(3);
    for (let i = 1; i < r.combinaciones.length; i++) expect(r.combinaciones[i - 1].metricas.dias).toBeLessThanOrEqual(r.combinaciones[i].metricas.dias);
  });

  it('respeta franjas bloqueadas', () => {
    const r = generarCombinaciones(['bd', 'ds'], todas, [{ dia: 'lu', inicio: h('18:00'), fin: h('23:00') }], opcionesPorDefecto());
    expect(r.combinaciones.map((c) => c.comisiones.map((x) => x.codigo).sort().join(' '))).toEqual(['K3052 K3062']);
  });

  it('día libre exige un día hábil sin clases', () => {
    const lu = com('p', 'P1', [['lu', '19:00', '21:00']]);
    const ma = com('q', 'Q1', [['ma', '19:00', '21:00']]);
    const mi = com('r', 'R1', [['mi', '19:00', '21:00']]);
    const ju = com('s', 'S1', [['ju', '19:00', '21:00']]);
    const vi = com('t', 'T1', [['vi', '19:00', '21:00']]);
    const vi2 = com('t', 'T2', [['sa', '09:00', '11:00']]);
    const r = generarCombinaciones(['p', 'q', 'r', 's', 't'], [lu, ma, mi, ju, vi, vi2], [], { ...opcionesPorDefecto(), diaLibre: true });
    expect(r.combinaciones).toHaveLength(1);
    expect(r.combinaciones[0].comisiones.some((c) => c.codigo === 'T2')).toBe(true);
  });

  it('turno preferido filtra comisiones y avisa si una materia se queda sin opciones', () => {
    const r = generarCombinaciones(['bd', 'eco'], todas, [], { ...opcionesPorDefecto(), turnos: ['noche'] });
    expect(r.combinaciones).toHaveLength(0);
    expect(r.sinOpciones).toEqual(['eco']);
  });

  it('fijar una comisión y descartar combinaciones', () => {
    const op = { ...opcionesPorDefecto(), fijadas: { bd: bd2.id } };
    const r = generarCombinaciones(['bd', 'ds'], todas, [], op);
    expect(r.combinaciones.every((c) => c.comisiones.some((x) => x.id === bd2.id))).toBe(true);
    expect(r.combinaciones).toHaveLength(2);
    const r2 = generarCombinaciones(['bd', 'ds'], todas, [], { ...op, descartadas: [r.combinaciones[0].clave] });
    expect(r2.combinaciones).toHaveLength(1);
  });

  it('avisa materias sin comisiones cargadas', () => {
    const r = generarCombinaciones(['bd', 'ia'], todas, [], opcionesPorDefecto());
    expect(r.sinComisiones).toEqual(['ia']);
    expect(r.combinaciones).toHaveLength(0);
  });

  it('corta en el límite', () => {
    const muchas: Comision[] = [];
    for (const m of ['a', 'b', 'c']) for (let i = 0; i < 10; i++) muchas.push(com(m, `${m}${i}`, [['sa', '08:00', '09:00']]));
    const r = generarCombinaciones(['a', 'b', 'c'], muchas, [], { ...opcionesPorDefecto(), superposicion: { tipo: 'sinLimite' } }, 50);
    expect(r.combinaciones).toHaveLength(50);
    expect(r.truncado).toBe(true);
  });
});

describe('estado de horarios', () => {
  it('valida lo importado', () => {
    const ids = new Set(['bd', 'ds']);
    const ok = { ...normalizarHorarios(undefined), materias: ['bd'], comisiones: [com('bd', 'K3051', [['lu', '19:00', '22:45']])] };
    expect(validarHorarios(ok, ids)).toEqual([]);
    const mal = { ...ok, materias: ['xx'], comisiones: [{ ...ok.comisiones[0], sede: 'Otra', bloques: [{ dia: 'do', inicio: 1, fin: 2 }] }] };
    expect(validarHorarios(mal, ids)).toHaveLength(3);
  });

  it('completa opciones faltantes', () => {
    const h = normalizarHorarios({ materias: ['bd'], opciones: { diaLibre: true } as never });
    expect(h.opciones.superposicion).toEqual({ tipo: 'ninguna' });
    expect(h.opciones.diaLibre).toBe(true);
    expect(h.favoritas).toEqual([]);
  });
});

describe('bloqueos', () => {
  it('une franjas contiguas y resta', () => {
    const u = unirBloqueos([
      { dia: 'lu', inicio: h('08:00'), fin: h('09:00') },
      { dia: 'lu', inicio: h('09:00'), fin: h('10:00') },
      { dia: 'ma', inicio: h('08:00'), fin: h('09:00') },
    ]);
    expect(u).toEqual([
      { dia: 'lu', inicio: h('08:00'), fin: h('10:00') },
      { dia: 'ma', inicio: h('08:00'), fin: h('09:00') },
    ]);
    expect(restarBloqueo(u, { dia: 'lu', inicio: h('08:30'), fin: h('09:00') })).toEqual([
      { dia: 'lu', inicio: h('08:00'), fin: h('08:30') },
      { dia: 'lu', inicio: h('09:00'), fin: h('10:00') },
      { dia: 'ma', inicio: h('08:00'), fin: h('09:00') },
    ]);
  });
});

describe('sin sábados y sin cambio de sede', () => {
  const a1 = com('bd', 'K1', [['lu', '19:00', '20:30']], 'Medrano');
  const a2 = com('bd', 'K2', [['sa', '08:00', '12:00']], 'Medrano');
  const b1 = com('eco', 'K3', [['lu', '21:00', '22:30']], 'Campus');
  const b2 = com('eco', 'K4', [['lu', '21:00', '22:30']], 'Medrano');
  const b3 = com('eco', 'K5', [['lu', '21:00', '22:30']], 'Virtual');
  const todas = [a1, a2, b1, b2, b3];

  it('sin sábados descarta las comisiones con clases el sábado', () => {
    const r = generarCombinaciones(['bd', 'eco'], todas, [], { ...opcionesPorDefecto(), sinSabados: true });
    expect(r.combinaciones.every((c) => c.comisiones.every((x) => x.bloques.every((b) => b.dia !== 'sa')))).toBe(true);
    expect(r.combinaciones).toHaveLength(3);
    const solo = generarCombinaciones(['bd'], [a2], [], { ...opcionesPorDefecto(), sinSabados: true });
    expect(solo.sinOpciones).toEqual(['bd']);
  });

  it('sin cambio de sede descarta Medrano y Campus el mismo día (virtual no cuenta)', () => {
    const r = generarCombinaciones(['bd', 'eco'], todas, [], { ...opcionesPorDefecto(), sinSabados: true, sinCambioSede: true });
    expect(r.combinaciones.map((c) => c.comisiones.map((x) => x.codigo).sort().join('+')).sort()).toEqual(['K1+K4', 'K1+K5']);
    const sinFiltro = generarCombinaciones(['bd', 'eco'], todas, [], { ...opcionesPorDefecto(), sinSabados: true });
    expect(sinFiltro.combinaciones.some((c) => c.metricas.cambiosSede > 0)).toBe(true);
  });
});
