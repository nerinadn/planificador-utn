import { asignacionElectivas, nivelDe, nota, type EstadoUsuario } from './estado';
import type { AnioFRBA, Plan } from './types';

export interface ProgresoElectivas {
  anioFRBA: AnioFRBA;
  requeridas: number;
  aprobadas: number;
  /** Cursando o regularizadas (todavía sin aprobar). */
  enCurso: number;
}

export interface Progreso {
  /** Unidades del plan: obligatorias (incluye PPS) + espacios electivos. */
  total: number;
  aprobadas: number;
  regulares: number;
  cursando: number;
  /** aprobadas / total, de 0 a 100. */
  porcentaje: number;
  /** Promedio de notas de las aprobadas (finales y aprobación directa, incluye electivas). null si no hay. */
  promedio: number | null;
  electivas: ProgresoElectivas[];
}

export function calcularProgreso(plan: Plan, u: EstadoUsuario): Progreso {
  const asig = asignacionElectivas(plan, u);
  const niveles = [
    ...plan.materias.map((m) => nivelDe(u, m.id)),
    ...plan.espaciosElectivos.map((s) => (asig[s.id] ? nivelDe(u, asig[s.id]!) : 0)),
  ];
  const cuenta = (n: number) => niveles.filter((x) => x === n).length;
  const aprobadas = cuenta(3);

  const notas = [...plan.materias, ...plan.electivas]
    .map((m) => nota(u, m.id))
    .filter((n): n is number => n != null);

  const electivas = plan.meta.electivasRequeridas.map((req) => {
    const espacios = plan.espaciosElectivos.filter((s) => s.anioFRBA === req.anioFRBA);
    const nivelesEsp = espacios.map((s) => (asig[s.id] ? nivelDe(u, asig[s.id]!) : 0));
    return {
      anioFRBA: req.anioFRBA,
      requeridas: req.cantidad,
      aprobadas: nivelesEsp.filter((n) => n === 3).length,
      enCurso: nivelesEsp.filter((n) => n === 1 || n === 2).length,
    };
  });

  return {
    total: niveles.length,
    aprobadas,
    regulares: cuenta(2),
    cursando: cuenta(1),
    porcentaje: niveles.length ? (aprobadas / niveles.length) * 100 : 0,
    promedio: notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null,
    electivas,
  };
}
