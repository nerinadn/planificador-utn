/** Validación del planificador importado (separada para que estado.ts no dependa de planificador.ts). */
import type { EstadoPlanificador } from './planificador';

export function validarPlanificador(x: unknown, ids: Set<string>): string[] {
  const e: string[] = [];
  if (typeof x !== 'object' || x === null) return ['planificador: no es un objeto'];
  const p = x as Partial<EstadoPlanificador>;
  if (!Array.isArray(p.escenarios)) return ['planificador: faltan los escenarios'];
  for (const s of p.escenarios) {
    if (!s || typeof s.id !== 'string' || typeof s.nombre !== 'string') {
      e.push('planificador: escenario inválido');
      continue;
    }
    if (!s.inicio || !Number.isInteger(s.inicio.anio) || ![1, 2].includes(s.inicio.c)) e.push(`planificador: ${s.nombre}: inicio inválido`);
    for (const c of s.cursadas ?? []) {
      if (!ids.has(c.id)) e.push(`planificador: ${s.nombre}: materia desconocida ${c.id}`);
      if (!Number.isInteger(c.anio) || ![1, 2].includes(c.c) || !['C', 'anual'].includes(c.modalidad)) e.push(`planificador: ${s.nombre}: cursada inválida (${c.id})`);
    }
    for (const f of s.finales ?? []) {
      if (!ids.has(f.id)) e.push(`planificador: ${s.nombre}: materia desconocida ${f.id}`);
      if (!Number.isInteger(f.anio) || !['feb', 'jul', 'dic'].includes(f.turno)) e.push(`planificador: ${s.nombre}: final inválido (${f.id})`);
    }
  }
  return e;
}

