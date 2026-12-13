import { describe, expect, it } from 'vitest';
import { plan, validarPlan } from './plan';

const porNumero = new Map(plan.materias.filter((m) => m.numero != null).map((m) => [m.numero!, m]));
const nums = (ids: string[]) => ids.map((id) => plan.materias.find((m) => m.id === id)!.numero).sort((a, b) => a! - b!);

describe('plan-2023.json', () => {
  it('es íntegro (ids, referencias, horas, sin ciclos)', () => {
    expect(validarPlan(plan)).toEqual([]);
  });

  it('tiene las 36 asignaturas numeradas + PPS, 19 electivas 3°/4° y 25 de 5°', () => {
    expect(porNumero.size).toBe(36);
    expect(plan.materias).toHaveLength(37);
    expect(plan.electivas.filter((e) => e.categoria === '3-4')).toHaveLength(19);
    expect(plan.electivas.filter((e) => e.categoria === '5')).toHaveLength(25);
  });

  it('electivas requeridas: 1 en 3°, 2 en 4°, 4 en 5°', () => {
    const cant = (a: number) => plan.espaciosElectivos.filter((e) => e.anioFRBA === a).length;
    expect([cant(3), cant(4), cant(5)]).toEqual([1, 2, 4]);
  });

  // Muestra de filas del PDF oficial de correlativas, por número de orden.
  it.each([
    [9, [1, 2], []],
    [19, [13, 16], [5, 6]],
    [23, [14, 16], [4, 6, 8]],
    [25, [19, 20, 23], [13, 14]],
    [30, [18, 23], [16]],
    [35, [26, 30], [20, 21]],
    [36, [25, 26, 30], [12, 20, 23]],
  ])('materia %i: cursadas %j, aprobadas %j', (n, cursadas, aprobadas) => {
    const m = porNumero.get(n)!;
    expect(nums(m.correlativas.cursar.cursadas)).toEqual(cursadas);
    expect(nums(m.correlativas.cursar.aprobadas)).toEqual(aprobadas);
  });

  it('Proyecto Final exige todas las previas para rendir', () => {
    expect(porNumero.get(36)!.correlativas.rendir.todasLasPrevias).toBe(true);
  });

  it('guarda año FRBA y nivel de ordenanza por separado', () => {
    const iys = plan.materias.find((m) => m.id === 'iys')!;
    expect([iys.anioFRBA, iys.nivelOrdenanza]).toEqual([1, 2]);
  });
});

describe('horarios 2023 (referencia)', () => {
  it('usan ids del plan, sedes y días válidos', async () => {
    const ref = (await import('../data/horarios-2023.json')).default as unknown as { materias: Record<string, { comision: string; sede: string | null; dias: Record<string, number[]> | null }[]> };
    const ids = new Set([...plan.materias.map((m) => m.id), ...plan.electivas.map((e) => e.id)]);
    for (const [id, filas] of Object.entries(ref.materias)) {
      expect(ids.has(id), id).toBe(true);
      for (const f of filas) {
        expect(f.comision).toMatch(/^[KZ]\d{4}$/);
        expect([null, 'Medrano', 'Campus', 'Virtual']).toContain(f.sede);
        for (const [d, ms] of Object.entries(f.dias ?? {})) {
          expect(['lu', 'ma', 'mi', 'ju', 'vi', 'sa']).toContain(d);
          expect(ms.every((m) => m >= 0 && m <= 6)).toBe(true);
        }
      }
    }
  });
});

describe('horarios 2026 (referencia)', () => {
  it('usan ids del plan, sedes y días válidos', async () => {
    const ref = (await import('../data/horarios-2026.json')).default as unknown as {
      materias: Record<string, { comision: string; sede: string | null; turno: string | null; dias: Record<string, number[]> }[]>;
    };
    const ids = new Set([...plan.materias.map((m) => m.id), ...plan.electivas.map((e) => e.id)]);
    expect(Object.keys(ref.materias).length).toBeGreaterThan(50);
    for (const [id, filas] of Object.entries(ref.materias)) {
      expect(ids.has(id), id).toBe(true);
      for (const f of filas) {
        expect(f.comision).toMatch(/^[KZV]\d{4}$/);
        expect(['Medrano', 'Campus', 'Medrano/Campus', 'Virtual']).toContain(f.sede);
        expect(['mañana', 'tarde', 'noche']).toContain(f.turno);
        expect(Object.keys(f.dias).length, `${id} ${f.comision}`).toBeGreaterThan(0);
        for (const [d, ms] of Object.entries(f.dias)) {
          expect(['lu', 'ma', 'mi', 'ju', 'vi', 'sa']).toContain(d);
          expect(ms.every((m) => m >= 0 && m <= 6)).toBe(true);
        }
      }
    }
  });

  it('coincide con la grilla del PDF en comisiones revisadas a mano', async () => {
    const ref = (await import('../data/horarios-2026.json')).default as unknown as { materias: Record<string, { comision: string; sede: string; dias: Record<string, number[]> }[]> };
    const c = (id: string, com: string) => ref.materias[id].find((x) => x.comision === com)!;
    expect(c('led', 'K1001')).toMatchObject({ sede: 'Campus', dias: { lu: [0, 1, 2] } });
    expect(c('led', 'K1005').dias).toEqual({ ma: [0, 1, 2] });
    expect(c('so', 'K3013').dias).toEqual({ sa: [0, 1, 2, 3, 4, 5, 6] });
    expect(c('aga', 'Z1001')).toMatchObject({ sede: 'Virtual', dias: { vi: [1, 2, 3, 4, 5] } });
    expect(c('ing1', 'V2022')).toMatchObject({ sede: 'Medrano', dias: { mi: [5, 6] } });
    expect(c('fis1', 'Z1001')).toMatchObject({ sede: 'Virtual', turno: 'mañana', dias: { lu: [1, 2, 3, 4, 5] } });
    expect(c('fis1', 'Z1064').dias).toEqual({ ma: [1, 2, 3, 4, 5], vi: [1, 2, 3, 4, 5] });
    expect(c('fis2', 'Z2056')).toMatchObject({ sede: 'Campus', turno: 'noche', dias: { vi: [1, 2, 3, 4, 5] } });
    // "BASES DE DATOS" es la obligatoria, no la electiva "Bases de Datos NoSQL"
    expect(ref.materias['bd'].length).toBeGreaterThan(0);
    expect(ref.materias['el-bases-de-datos-nosql'].every((x) => x.comision.startsWith('K5'))).toBe(true);
  });
});
