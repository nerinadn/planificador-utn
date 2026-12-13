import { describe, expect, it } from 'vitest';
import { plan } from './plan';
import { estadoVacio } from './estado';
import { ubicarPlan } from './ubicacion';
import { correlativasTransitivas } from './correlatividades';

const anio = (u = estadoVacio(), a: number) => ubicarPlan(plan, u).find((x) => x.anioFRBA === a)!;

describe('ubicarPlan', () => {
  it('ubica cada materia y espacio exactamente una vez', () => {
    const todos = ubicarPlan(plan, estadoVacio()).flatMap((a) => [...a.anuales, ...a.flexibles, ...a.c1, ...a.c2]);
    expect(todos).toHaveLength(plan.materias.length + plan.espaciosElectivos.length);
    expect(new Set(todos).size).toBe(todos.length);
  });

  it('las anuales ocupan los dos cuatrimestres (lista aparte)', () => {
    expect(anio(undefined, 1).anuales.sort()).toEqual(['ac', 'aed', 'led', 'spn']);
    expect(anio(undefined, 5).anuales.sort()).toEqual(['pf', 'pps']);
  });

  it('si una cuatrimestral depende de otra del mismo año, va después', () => {
    const a3 = anio(undefined, 3);
    expect(a3.c1).toContain('cdd');
    expect(a3.c2).toContain('rd');
    const a4 = anio(undefined, 4);
    expect(a4.c1).toEqual(expect.arrayContaining(['an', 'sim']));
    expect(a4.c2).toEqual(expect.arrayContaining(['io', 'tpa', 'cdatos']));
  });

  it('las que pueden ser cuatrimestrales o anuales no se ubican (se elige al planificar)', () => {
    const flex = ubicarPlan(plan, estadoVacio()).flatMap((a) => a.flexibles).sort();
    expect(flex).toEqual(['aga', 'am1', 'am2', 'fis1', 'fis2', 'pye']);
    // aunque se pida un cuatrimestre, siguen flexibles
    const u = { ...estadoVacio(), cuatrimestres: { am1: '2C' as const } };
    expect(anio(u, 1).flexibles).toContain('am1');
    expect(anio(u, 1).c2).not.toContain('am1');
  });

  it('respeta el cuatrimestre que elige el usuario', () => {
    const u = { ...estadoVacio(), cuatrimestres: { iys: '2C' as const } };
    const a1 = anio(u, 1);
    expect(a1.c2).toContain('iys');
    expect(a1.automaticos).not.toContain('iys');
  });

  it('equilibra las horas entre cuatrimestres', () => {
    const a2 = anio(undefined, 2);
    const horas = (ids: string[]) =>
      ids.reduce((s, id) => s + (plan.materias.find((m) => m.id === id)?.modalidades[0].horasSemanales ?? 0), 0);
    expect(Math.abs(horas(a2.c1) - horas(a2.c2))).toBeLessThanOrEqual(6);
  });
});

describe('correlativasTransitivas', () => {
  it('incluye toda la cadena hacia atrás', () => {
    expect(correlativasTransitivas(plan, 'an').sort()).toEqual(['aga', 'am1', 'am2']);
    expect(correlativasTransitivas(plan, 'electiva-3-1').sort()).toEqual(['aed', 'asi', 'led', 'pdp', 'spn', 'ssl']);
  });
});
