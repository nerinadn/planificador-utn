import { describe, expect, it } from 'vitest';
import { plan } from './plan';
import { asignacionElectivas, estadoVacio, validarEstado, type EstadoMateria, type EstadoUsuario } from './estado';
import {
  bloqueosTransitivos,
  correlativasTransitivas,
  desbloquea,
  desbloqueaTransitivo,
  disponiblesParaCursar,
  finalesDisponibles,
  nuevasHabilitadas,
  puedeCursar,
  puedeRendir,
} from './correlatividades';
import { calcularProgreso } from './progreso';

const R: EstadoMateria = { estado: 'regular', fechaFirma: '2025-07-01' };
const A = (nota = 8): EstadoMateria => ({ estado: 'aprobada', nota, fecha: '2025-12-01' });
const C: EstadoMateria = { estado: 'cursando' };

function estado(materias: Record<string, EstadoMateria>, electivasAsignadas: Record<string, string> = {}): EstadoUsuario {
  return { ...estadoVacio(), materias, electivasAsignadas };
}

/** Todo aprobado salvo lo indicado. */
function todoAprobadoMenos(...excepto: string[]): Record<string, EstadoMateria> {
  return Object.fromEntries(plan.materias.filter((m) => !excepto.includes(m.id)).map((m) => [m.id, A()]));
}

const ids = (f: { id: string }[]) => f.map((x) => x.id).sort();
const sorted = (x: string[]) => [...x].sort();

describe('puedeCursar', () => {
  it('sin nada aprobado solo habilita las materias sin correlativas', () => {
    const d = disponiblesParaCursar(plan, estadoVacio());
    expect(sorted(d.materias)).toEqual(sorted(['am1', 'aga', 'fis1', 'ing1', 'led', 'aed', 'ac', 'spn', 'iys']));
    expect(d.espacios).toEqual([]);
    expect(d.electivas).toEqual([]);
  });

  it('informa la correlativa cursada que falta', () => {
    const r = puedeCursar(plan, estado({ am1: R }), 'am2');
    expect(r.ok).toBe(false);
    expect(r.faltan).toEqual([{ id: 'aga', requerido: 'cursada' }]);
  });

  it('una correlativa regular no alcanza cuando se pide aprobada', () => {
    const u = estado({ ssl: R, asi: R, led: R, aed: R });
    expect(ids(puedeCursar(plan, u, 'bd').faltan)).toEqual(['aed', 'led']);
    expect(puedeCursar(plan, u, 'bd').faltan.every((f) => f.requerido === 'aprobada')).toBe(true);
    expect(puedeCursar(plan, estado({ ssl: R, asi: R, led: A(), aed: A() }), 'bd').ok).toBe(true);
  });

  it('aprobación directa cuenta como aprobada', () => {
    const ad: EstadoMateria = { estado: 'aprobacionDirecta', nota: 9, fecha: '2025-12-01' };
    expect(puedeCursar(plan, estado({ am1: ad, aga: ad }), 'eco').ok).toBe(true);
  });

  it('"próximo cuatrimestre": lo que estoy cursando cuenta como regular (solo para cursadas)', () => {
    const u = estado({ am1: C, aga: C });
    expect(puedeCursar(plan, u, 'am2').ok).toBe(false);
    expect(puedeCursar(plan, u, 'am2', { cursandoCuentaComoRegular: true }).ok).toBe(true);
    expect(disponiblesParaCursar(plan, u).materias).toContain('am2');
    expect(disponiblesParaCursar(plan, u).materias).not.toContain('eco'); // pide aprobadas
  });

  it('no ofrece lo que ya estoy cursando, regularicé o aprobé', () => {
    const u = estado({ am1: C, aga: R, fis1: A() });
    expect(puedeCursar(plan, u, 'am1').motivo).toBe('cursando');
    expect(puedeCursar(plan, u, 'aga').motivo).toBe('yaRegular');
    expect(puedeCursar(plan, u, 'fis1').motivo).toBe('yaAprobada');
    const d = disponiblesParaCursar(plan, u).materias;
    expect(d).not.toContain('am1');
    expect(d).not.toContain('aga');
    expect(d).not.toContain('fis1');
  });

  it('los espacios electivos usan las correlativas de su categoría', () => {
    const u = estado({ asi: R, ssl: R });
    expect(puedeCursar(plan, u, 'electiva-3-1').faltan).toEqual([{ id: 'pdp', requerido: 'cursada' }]);
    const u2 = estado({ asi: R, ssl: R, pdp: R });
    const d = disponiblesParaCursar(plan, u2);
    expect(sorted(d.espacios)).toEqual(['electiva-3-1', 'electiva-4-1', 'electiva-4-2']);
    expect(d.electivas).toHaveLength(19);
  });
});

describe('puedeRendir', () => {
  it('exige la materia regularizada', () => {
    expect(puedeRendir(plan, estadoVacio(), 'am1').motivo).toBe('noRegular');
    expect(puedeRendir(plan, estado({ am1: R }), 'am1').ok).toBe(true);
    expect(puedeRendir(plan, estado({ am1: A() }), 'am1').motivo).toBe('yaAprobada');
  });

  it('exige aprobadas todas las correlativas, también las de la columna "cursadas"', () => {
    const u = estado({ am1: R, aga: A(), am2: R });
    const r = puedeRendir(plan, u, 'am2');
    expect(r.ok).toBe(false);
    expect(r.faltan).toEqual([{ id: 'am1', requerido: 'aprobada' }]);
    expect(puedeRendir(plan, estado({ am1: A(), aga: A(), am2: R }), 'am2').ok).toBe(true);
  });

  it('PPS (literal): se acredita con los requisitos de inscripción a Proyecto Final', () => {
    const u = estado({ pps: R, ics: R, rd: R, adsi: R, ing2: A(), ds: A(), dsi: A() });
    expect(puedeRendir(plan, u, 'pps').ok).toBe(true);
  });

  it('Proyecto Final: para rendir pide todas las previas aprobadas (sin contar PPS)', () => {
    const asign = {
      'electiva-3-1': 'el-criptografia',
      'electiva-4-1': 'el-ciberseguridad',
      'electiva-4-2': 'el-patrones-algoritmicos',
      'electiva-5-1': 'el-bioinformatica',
      'electiva-5-2': 'el-pericias-informaticas',
      'electiva-5-3': 'el-inteligencia-de-negocios',
    };
    const electivasAprob = Object.fromEntries(Object.values(asign).map((e) => [e, A()]));
    const base = { ...todoAprobadoMenos('pf', 'pps'), ...electivasAprob, pf: R };

    const r = puedeRendir(plan, estado(base, asign), 'pf');
    expect(r.ok).toBe(false);
    expect(r.faltan).toEqual([{ id: 'electiva-5-4', requerido: 'aprobada' }]);

    const completo = estado({ ...base, 'el-bases-de-datos-nosql': A() }, asign);
    expect(puedeRendir(plan, completo, 'pf').ok).toBe(true);
    expect(finalesDisponibles(plan, completo)).toEqual(['pf']);
  });
});

describe('bloqueos y desbloqueos', () => {
  it('bloqueosTransitivos recorre toda la cadena', () => {
    const b = bloqueosTransitivos(plan, estadoVacio(), 'bd');
    expect(ids(b)).toEqual(['aed', 'asi', 'led', 'spn', 'ssl']);
    expect(b.find((f) => f.id === 'aed')!.requerido).toBe('aprobada');
    expect(b.find((f) => f.id === 'spn')!.requerido).toBe('cursada');
  });

  it('desbloquea: dependientes directos con el tipo de requisito', () => {
    const d = desbloquea(plan, 'aed');
    expect(ids(d)).toEqual(['asi', 'bd', 'ds', 'dsi', 'pdp', 'ssl']);
    expect(d.find((x) => x.id === 'ssl')).toEqual({ id: 'ssl', para: 'cursar', requerido: 'cursada' });
    expect(d.find((x) => x.id === 'bd')).toEqual({ id: 'bd', para: 'cursar', requerido: 'aprobada' });
  });

  it('desbloquea incluye los espacios electivos', () => {
    expect(ids(desbloquea(plan, 'pdp'))).toEqual(
      ['ds', 'dsi', 'electiva-3-1', 'electiva-4-1', 'electiva-4-2', 'ics'].sort(),
    );
    expect(desbloqueaTransitivo(plan, 'am1')).toContain('ia');
  });

  it('correlativasTransitivas: toda la cadena hacia atrás', () => {
    expect(sorted(correlativasTransitivas(plan, 'an'))).toEqual(['aga', 'am1', 'am2']);
    expect(sorted(correlativasTransitivas(plan, 'electiva-3-1'))).toEqual(['aed', 'asi', 'led', 'pdp', 'spn', 'ssl']);
  });

  it('nuevasHabilitadas: qué se habilita al aprobar una materia', () => {
    const u = estado({ aga: A() });
    expect(sorted(nuevasHabilitadas(plan, u, 'am1'))).toEqual(['am2', 'eco', 'pye']);
  });
});

describe('electivas y progreso', () => {
  it('asigna automáticamente electivas cursadas a los espacios libres de su categoría', () => {
    const u = estado(
      { 'el-criptografia': A(), 'el-ciberseguridad': C, 'el-bioinformatica': R },
      { 'electiva-4-2': 'el-criptografia' },
    );
    const a = asignacionElectivas(plan, u);
    expect(a['electiva-4-2']).toBe('el-criptografia');
    expect(a['electiva-3-1']).toBe('el-ciberseguridad');
    expect(a['electiva-4-1']).toBeNull();
    expect(a['electiva-5-1']).toBe('el-bioinformatica');
  });

  it('calcula porcentaje, promedio y electivas por año', () => {
    const u = estado({ am1: A(6), aga: A(10), fis1: R, ac: C, 'el-criptografia': A(8) });
    const p = calcularProgreso(plan, u);
    expect(p.total).toBe(37 + 7);
    expect(p.aprobadas).toBe(3);
    expect(p.regulares).toBe(1);
    expect(p.cursando).toBe(1);
    expect(p.porcentaje).toBeCloseTo((3 / 44) * 100);
    expect(p.promedio).toBe(8);
    expect(p.electivas).toEqual([
      { anioFRBA: 3, requeridas: 1, aprobadas: 1, enCurso: 0 },
      { anioFRBA: 4, requeridas: 2, aprobadas: 0, enCurso: 0 },
      { anioFRBA: 5, requeridas: 4, aprobadas: 0, enCurso: 0 },
    ]);
  });

  it('validarEstado detecta datos inválidos', () => {
    expect(validarEstado(plan, estado({ am1: A() }))).toEqual([]);
    const malo = {
      version: 1,
      materias: { xx: R, am1: { estado: 'aprobada', nota: 12, fecha: '' } },
      electivasAsignadas: { 'electiva-3-1': 'el-bioinformatica' },
    };
    const e = validarEstado(plan, malo);
    expect(e).toContain('materia desconocida: xx');
    expect(e).toContain('am1: nota fuera de rango (1–10)');
    expect(e).toContain('am1: falta la fecha');
    expect(e).toContain('el-bioinformatica no es de la categoría de electiva-3-1');
  });
});
