import { describe, expect, it } from 'vitest';
import { plan } from './plan';
import { estadoVacio, type EstadoMateria, type EstadoUsuario } from './estado';
import {
  alturas,
  cargaPorCuatri,
  egreso,
  etiquetaOrden,
  inicioSugerido,
  ordenCuatri,
  ordenTurno,
  pendientes,
  primerCuatriPosible,
  primerTurnoPosible,
  promocionable,
  ubicacionCursada,
  ubicacionFinal,
  problemasNuevos,
  proyectar,
  requisitosEgreso,
  sugerirPlan,
  validarEscenario,
  type Escenario,
} from './planificador';
import { validarPlanificador } from './planificador-validacion';
import { nivelId } from './correlatividades';

const ap: EstadoMateria = { estado: 'aprobada', nota: 8, fecha: '2026-12-01' };
const con = (aprobadas: string[], extra: Record<string, EstadoMateria> = {}): EstadoUsuario => ({
  ...estadoVacio(),
  materias: { ...Object.fromEntries(aprobadas.map((id) => [id, ap])), ...extra },
});
const PRIMERO = ['am1', 'aga', 'fis1', 'led', 'aed', 'ac', 'spn', 'iys'];
const esc = (e: Partial<Escenario>): Escenario => ({ id: 'a', nombre: 'A', inicio: { anio: 2027, c: 1 }, cursadas: [], finales: [], ...e });

describe('línea de tiempo', () => {
  it('ordena turnos y cuatrimestres', () => {
    expect(ordenTurno(2027, 'feb')).toBeLessThan(ordenCuatri(2027, 1));
    expect(ordenCuatri(2027, 1)).toBeLessThan(ordenTurno(2027, 'jul'));
    expect(ordenTurno(2027, 'jul')).toBeLessThan(ordenCuatri(2027, 2));
    expect(ordenCuatri(2027, 2)).toBeLessThan(ordenTurno(2027, 'dic'));
    expect(ordenTurno(2027, 'dic')).toBeLessThan(ordenTurno(2028, 'feb'));
    expect(etiquetaOrden(ordenTurno(2029, 'dic'))).toBe('Turno de diciembre 2029');
  });

  it('sugiere el inicio según la fecha', () => {
    expect(inicioSugerido(new Date(2026, 11, 12))).toEqual({ anio: 2027, c: 1 });
    expect(inicioSugerido(new Date(2027, 3, 1))).toEqual({ anio: 2027, c: 2 });
  });
});

describe('proyección', () => {
  it('lo cursado antes cuenta como regular y los finales como aprobados', () => {
    const e = esc({ cursadas: [{ id: 'am2', anio: 2027, c: 1, modalidad: 'C' }], finales: [{ id: 'am2', anio: 2027, turno: 'jul' }] });
    const u = con(PRIMERO);
    expect(nivelId(plan, proyectar(plan, u, e, ordenCuatri(2027, 1)), 'am2')).toBe(0);
    expect(nivelId(plan, proyectar(plan, u, e, ordenTurno(2027, 'jul')), 'am2')).toBe(2);
    expect(nivelId(plan, proyectar(plan, u, e, ordenCuatri(2027, 2)), 'am2')).toBe(3);
  });

  it('las anuales terminan en el 2C y lo que se cursa hoy cuenta como regular', () => {
    const e = esc({ cursadas: [{ id: 'asi', anio: 2027, c: 1, modalidad: 'anual' }] });
    const u = con(PRIMERO, { ing1: { estado: 'cursando' } });
    expect(nivelId(plan, proyectar(plan, u, e, ordenCuatri(2027, 2)), 'asi')).toBe(0);
    expect(nivelId(plan, proyectar(plan, u, e, ordenTurno(2027, 'dic')), 'asi')).toBe(2);
    expect(nivelId(plan, proyectar(plan, u, e, ordenCuatri(2027, 1)), 'ing1')).toBe(2);
  });

  it('los espacios electivos se proyectan con una electiva de su categoría', () => {
    const e = esc({ cursadas: [{ id: 'electiva-5-2', anio: 2030, c: 1, modalidad: 'C', promocion: true }] });
    const p = proyectar(plan, estadoVacio(), e, ordenCuatri(2030, 2));
    expect(nivelId(plan, p, 'electiva-5-2')).toBe(3);
    expect(nivelId(plan, p, 'electiva-5-1')).toBe(0);
  });
});

describe('validación', () => {
  it('avisa correlativas para cursar según lo planificado antes', () => {
    const u = con(['am1', 'aga']);
    // AM II necesita AM I y Álgebra cursadas: ok. Física II necesita Física I: falta.
    const e = esc({
      cursadas: [
        { id: 'am2', anio: 2027, c: 1, modalidad: 'C' },
        { id: 'fis2', anio: 2027, c: 1, modalidad: 'C' },
      ],
    });
    const p = validarEscenario(plan, u, e);
    expect(p.map((x) => x.clave)).toEqual(['cursada:fis2:correlativas']);
    expect(p[0].faltan).toEqual([{ id: 'fis1', requerido: 'cursada' }]);
    // Si Física I se cursa en el 1C, Física II en el 2C queda bien; en el mismo cuatrimestre no.
    const e2 = esc({
      cursadas: [
        { id: 'fis1', anio: 2027, c: 1, modalidad: 'C' },
        { id: 'fis2', anio: 2027, c: 2, modalidad: 'C' },
      ],
    });
    expect(validarEscenario(plan, u, e2)).toEqual([]);
  });

  it('valida finales: regularidad previa y correlativas aprobadas', () => {
    const u = con(PRIMERO);
    const e = esc({
      cursadas: [{ id: 'am2', anio: 2027, c: 2, modalidad: 'C' }],
      finales: [{ id: 'am2', anio: 2027, turno: 'jul' }],
    });
    expect(validarEscenario(plan, u, e).map((x) => x.clave)).toEqual(['final:am2:noRegular']);
    // Probabilidad necesita AM I y Álgebra (aprobadas): con el final en diciembre ok
    const e2 = esc({
      cursadas: [{ id: 'pye', anio: 2027, c: 1, modalidad: 'C' }],
      finales: [{ id: 'pye', anio: 2027, turno: 'jul' }],
    });
    expect(validarEscenario(plan, u, e2)).toEqual([]);
  });

  it('anuales en 1C, modalidades y repetidas', () => {
    const u = con(PRIMERO);
    const e = esc({
      cursadas: [
        { id: 'asi', anio: 2027, c: 2, modalidad: 'anual' },
        { id: 'ssl', anio: 2027, c: 1, modalidad: 'anual' },
        { id: 'pdp', anio: 2027, c: 1, modalidad: 'C' },
        { id: 'pdp', anio: 2027, c: 2, modalidad: 'C' },
        { id: 'am1', anio: 2027, c: 1, modalidad: 'C' },
      ],
    });
    const claves = validarEscenario(plan, u, e).map((x) => x.clave);
    expect(claves).toContain('cursada:asi:anualEn2C');
    expect(claves).toContain('cursada:ssl:modalidad');
    expect(claves).toContain('cursada:pdp:repetida');
    expect(claves).toContain('cursada:am1:yaRegular');
  });

  it('un final sin la cursada regularizada antes no aprueba nada', () => {
    const u = con(PRIMERO);
    // Paradigmas cursada en 2030 pero con final en julio 2027: el final no vale y Desarrollo de SW (2028) se rompe.
    const e = esc({
      cursadas: [
        { id: 'pdp', anio: 2030, c: 1, modalidad: 'C' },
        { id: 'asi', anio: 2027, c: 1, modalidad: 'anual' },
        { id: 'ds', anio: 2028, c: 1, modalidad: 'C' },
      ],
      finales: [{ id: 'pdp', anio: 2027, turno: 'jul' }],
    });
    const claves = validarEscenario(plan, u, e).map((x) => x.clave);
    expect(claves).toContain('final:pdp:noRegular');
    expect(claves).toContain('cursada:ds:correlativas');
  });

  it('detecta lo que rompe un cambio', () => {
    const u = con(['am1', 'aga', 'fis1']);
    const antes = esc({ cursadas: [{ id: 'am2', anio: 2027, c: 1, modalidad: 'C' }, { id: 'an', anio: 2027, c: 2, modalidad: 'C' }] });
    // Análisis Numérico necesita AM II cursada: si AM II pasa al 2C, se rompe.
    const despues = esc({ cursadas: [{ id: 'am2', anio: 2027, c: 2, modalidad: 'C' }, { id: 'an', anio: 2027, c: 2, modalidad: 'C' }] });
    const n = problemasNuevos(validarEscenario(plan, u, antes), validarEscenario(plan, u, despues));
    expect(n.map((x) => x.clave)).toEqual(['cursada:an:correlativas']);
  });
});

describe('carga y egreso', () => {
  it('suma horas por cuatrimestre; las anuales ocupan los dos', () => {
    const e = esc({
      cursadas: [
        { id: 'am1', anio: 2027, c: 1, modalidad: 'anual' },
        { id: 'aed', anio: 2027, c: 1, modalidad: 'anual' },
        { id: 'iys', anio: 2027, c: 2, modalidad: 'C' },
      ],
    });
    const c = cargaPorCuatri(plan, e);
    expect(c.get(ordenCuatri(2027, 1))!.horas).toBe(10);
    expect(c.get(ordenCuatri(2027, 2))!.horas).toBe(14);
  });

  it('egreso: incompleto hasta que todo queda aprobado', () => {
    expect(egreso(plan, estadoVacio(), esc({})).completo).toBe(false);
    const todo = con(requisitosEgreso(plan).filter((id) => !id.startsWith('electiva-')));
    const u: EstadoUsuario = { ...todo, materias: { ...todo.materias } };
    const elec = plan.electivas;
    const usadas = ['electiva-3-1', 'electiva-4-1', 'electiva-4-2', 'electiva-5-1', 'electiva-5-2', 'electiva-5-3'];
    const asignadas: Record<string, string> = {};
    usadas.forEach((s) => {
      const cat = plan.espaciosElectivos.find((x) => x.id === s)!.categoria;
      const el = elec.find((e) => e.categoria === cat && !Object.values(asignadas).includes(e.id))!;
      asignadas[s] = el.id;
      u.materias[el.id] = ap;
    });
    u.electivasAsignadas = asignadas;
    const e = esc({ cursadas: [{ id: 'electiva-5-4', anio: 2027, c: 1, modalidad: 'C' }], finales: [{ id: 'electiva-5-4', anio: 2027, turno: 'dic' }] });
    const r = egreso(plan, u, e);
    expect(r).toEqual({ completo: true, orden: ordenTurno(2027, 'dic'), faltan: [] });
    expect(pendientes(plan, u, e)).toEqual({ cursar: [], rendir: [] });
  });
});

describe('sugerir plan', () => {
  it('desde cero: válido, completo y respetando los límites', () => {
    const op = { inicio: { anio: 2027, c: 1 as const }, maxMaterias: 5, maxHoras: null, modalidadFlexibles: 'C' as const, maxFinalesPorTurno: 4 };
    const s = sugerirPlan(plan, estadoVacio(), op);
    const e = esc(s);
    expect(validarEscenario(plan, estadoVacio(), e)).toEqual([]);
    const eg = egreso(plan, estadoVacio(), e);
    expect(eg.completo).toBe(true);
    for (const c of cargaPorCuatri(plan, e).values()) expect(c.cursadas.filter((x) => x.id !== 'pps').length).toBeLessThanOrEqual(5);
    const porTurno = new Map<string, number>();
    for (const f of e.finales) porTurno.set(`${f.anio}${f.turno}`, (porTurno.get(`${f.anio}${f.turno}`) ?? 0) + 1);
    expect(Math.max(...porTurno.values())).toBeLessThanOrEqual(4);
    // Con más materias por cuatrimestre se recibe antes (o igual).
    const s8 = esc(sugerirPlan(plan, estadoVacio(), { ...op, maxMaterias: 8, maxFinalesPorTurno: null }));
    expect(egreso(plan, estadoVacio(), s8).orden!).toBeLessThanOrEqual(eg.orden!);
  });

  it('respeta un tope de horas y las anuales empiezan en 1C', () => {
    const op = { inicio: { anio: 2027, c: 2 as const }, maxMaterias: null, maxHoras: 24, modalidadFlexibles: 'anual' as const, maxFinalesPorTurno: null };
    const e = esc(sugerirPlan(plan, con(['am1']), op));
    e.inicio = op.inicio;
    expect(validarEscenario(plan, con(['am1']), e)).toEqual([]);
    for (const c of cargaPorCuatri(plan, e).values()) expect(c.horas).toBeLessThanOrEqual(24);
    expect(e.cursadas.filter((c) => c.modalidad === 'anual').every((c) => c.c === 1)).toBe(true);
  });

  it('prioriza las cadenas largas', () => {
    const h = alturas(plan);
    expect(h.get('aed')!).toBeGreaterThan(h.get('iys')!);
    expect(h.get('pf')).toBe(0);
  });
});

describe('validarPlanificador', () => {
  it('rechaza ids desconocidos y datos inválidos', () => {
    const ids = new Set(requisitosEgreso(plan));
    expect(validarPlanificador({ escenarios: [esc({ cursadas: [{ id: 'am1', anio: 2027, c: 1, modalidad: 'C' }] })], activo: 'a' }, ids)).toEqual([]);
    expect(validarPlanificador({ escenarios: [esc({ cursadas: [{ id: 'xx', anio: 2027, c: 3 as never, modalidad: 'C' }] })] }, ids)).toHaveLength(2);
  });
});

describe('promoción', () => {
  it('solo las materias cuyo programa prevé aprobación directa', () => {
    expect(['am1', 'aga', 'am2', 'pye', 'iys', 'ing1', 'ing2', 'eco'].every((id) => promocionable(plan, id))).toBe(true);
    expect(promocionable(plan, 'aed')).toBe(false);
    const u = con(PRIMERO);
    const e = esc({
      cursadas: [
        { id: 'am2', anio: 2027, c: 1, modalidad: 'C', promocion: true },
        { id: 'pdp', anio: 2027, c: 1, modalidad: 'C', promocion: true },
      ],
    });
    expect(validarEscenario(plan, u, e).map((p) => p.clave)).toEqual(['cursada:pdp:noPromocionable']);
    // Promocionada no queda como final pendiente
    expect(pendientes(plan, u, e).rendir).not.toContain('am2');
  });

  it('el plan sugerido puede promocionar las promocionables (sin final)', () => {
    const op = { inicio: { anio: 2027, c: 1 as const }, maxMaterias: 5, maxHoras: null, modalidadFlexibles: 'C' as const, maxFinalesPorTurno: null, promocionar: true };
    const e = esc(sugerirPlan(plan, estadoVacio(), op));
    expect(validarEscenario(plan, estadoVacio(), e)).toEqual([]);
    expect(e.cursadas.filter((c) => c.promocion).map((c) => c.id).sort()).toEqual(['aga', 'am1', 'am2', 'eco', 'ing1', 'ing2', 'iys', 'pye']);
    expect(e.finales.some((f) => f.id === 'am1')).toBe(false);
    expect(egreso(plan, estadoVacio(), e).completo).toBe(true);
  });
});

describe('dónde se puede ubicar', () => {
  it('una materia no puede ir junto con su correlativa: se desbloquea en el cuatrimestre siguiente', () => {
    const u = con(['am1', 'aga']);
    const e = esc({ cursadas: [{ id: 'fis1', anio: 2027, c: 1, modalidad: 'C' }] });
    const mismo = ubicacionCursada(plan, u, e, 'fis2', ordenCuatri(2027, 1));
    expect(mismo.ok).toBe(false);
    expect(mismo.faltan).toEqual([{ id: 'fis1', requerido: 'cursada' }]);
    expect(ubicacionCursada(plan, u, e, 'fis2', ordenCuatri(2027, 2)).ok).toBe(true);
    expect(primerCuatriPosible(plan, u, e, 'fis2')).toBe(ordenCuatri(2027, 2));
    // Sin Física I planificada, Física II no se habilita nunca.
    expect(primerCuatriPosible(plan, u, esc({}), 'fis2')).toBeNull();
  });

  it('anuales solo en 1C; al mover una cursada no cuenta su propia ubicación anterior', () => {
    const u = con(PRIMERO);
    expect(ubicacionCursada(plan, u, esc({}), 'asi', ordenCuatri(2027, 2)).motivo).toMatch(/anuales/);
    const e = esc({ cursadas: [{ id: 'pdp', anio: 2027, c: 1, modalidad: 'C' }] });
    expect(ubicacionCursada(plan, u, e, 'pdp', ordenCuatri(2027, 2)).ok).toBe(true);
  });

  it('finales: después de regularizar y con las correlativas aprobadas', () => {
    const u = con(PRIMERO);
    const e = esc({ cursadas: [{ id: 'am2', anio: 2027, c: 1, modalidad: 'C' }] });
    expect(ubicacionFinal(plan, u, e, 'am2', ordenTurno(2027, 'feb')).ok).toBe(false);
    expect(primerTurnoPosible(plan, u, e, 'am2')).toBe(ordenTurno(2027, 'jul'));
    const promo = esc({ cursadas: [{ id: 'am2', anio: 2027, c: 1, modalidad: 'C', promocion: true }] });
    expect(ubicacionFinal(plan, u, promo, 'am2', ordenTurno(2027, 'jul')).motivo).toMatch(/promoción/);
  });
});
