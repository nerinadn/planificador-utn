import planJson from '../data/plan-2023.json';
import type { Materia, Modalidad, Plan, Requisitos } from './types';

export const plan = planJson as Plan;

const SEMANAS: Record<Modalidad['duracion'], number> = { anual: 32, '1C': 16, '2C': 16, C: 16 };

/**
 * Chequea la integridad del plan. Devuelve la lista de problemas (vacía si está bien).
 * Pensado para correr en tests y al importar un plan editado a mano.
 */
export function validarPlan(p: Plan): string[] {
  const errores: string[] = [];
  const ids = new Set<string>();

  for (const m of [...p.materias, ...p.electivas]) {
    if (ids.has(m.id)) errores.push(`id duplicado: ${m.id}`);
    ids.add(m.id);
  }
  for (const e of p.espaciosElectivos) {
    if (ids.has(e.id)) errores.push(`id duplicado: ${e.id}`);
    ids.add(e.id);
  }

  const materiaIds = new Set(p.materias.map((m) => m.id));
  const revisarReq = (origen: string, r: Requisitos) => {
    for (const id of [...r.cursadas, ...r.aprobadas]) {
      if (!materiaIds.has(id)) errores.push(`${origen}: correlativa inexistente "${id}"`);
      if (id === origen) errores.push(`${origen}: es correlativa de sí misma`);
    }
  };

  for (const m of [...p.materias, ...p.electivas]) {
    revisarReq(m.id, m.correlativas.cursar);
    revisarReq(m.id, m.correlativas.rendir);
    if (m.modalidades.length === 0) errores.push(`${m.id}: sin modalidades`);
    for (const mod of m.modalidades) {
      if (mod.horasSemanales != null && mod.horasTotales != null) {
        const esperado = mod.horasSemanales * SEMANAS[mod.duracion];
        if (esperado !== mod.horasTotales) {
          errores.push(`${m.id}: ${mod.horasSemanales} h/sem × ${SEMANAS[mod.duracion]} ≠ ${mod.horasTotales} h totales`);
        }
      }
    }
  }

  for (const [cat, c] of Object.entries(p.categoriasElectivas)) {
    revisarReq(`categoria ${cat}`, c.correlativas.cursar);
    revisarReq(`categoria ${cat}`, c.correlativas.rendir);
  }

  const ciclo = buscarCiclo(p.materias);
  if (ciclo) errores.push(`ciclo de correlatividades: ${ciclo.join(' → ')}`);

  for (const req of p.meta.electivasRequeridas) {
    const n = p.espaciosElectivos.filter((e) => e.anioFRBA === req.anioFRBA).length;
    if (n !== req.cantidad) errores.push(`año ${req.anioFRBA}: ${n} espacios electivos, se requieren ${req.cantidad}`);
  }

  return errores;
}

/** Busca un ciclo en el grafo "materia → correlativas para cursar". */
function buscarCiclo(materias: Materia[]): string[] | null {
  const deps = new Map(
    materias.map((m) => [m.id, [...m.correlativas.cursar.cursadas, ...m.correlativas.cursar.aprobadas]]),
  );
  const estado = new Map<string, 'visitando' | 'listo'>();
  const pila: string[] = [];

  const visitar = (id: string): string[] | null => {
    if (estado.get(id) === 'listo') return null;
    if (estado.get(id) === 'visitando') return [...pila.slice(pila.indexOf(id)), id];
    estado.set(id, 'visitando');
    pila.push(id);
    for (const d of deps.get(id) ?? []) {
      const c = visitar(d);
      if (c) return c;
    }
    pila.pop();
    estado.set(id, 'listo');
    return null;
  };

  for (const m of materias) {
    const c = visitar(m.id);
    if (c) return c;
  }
  return null;
}

/** Modalidad por defecto (la primera). */
export const modalidadPorDefecto = (m: { modalidades: Modalidad[] }) => m.modalidades[0];
