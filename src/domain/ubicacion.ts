import type { EstadoUsuario } from './estado';
import type { AnioFRBA, Modalidad, Plan } from './types';

/** Algo que ocupa lugar en el plan: materia obligatoria o espacio electivo. */
export interface ItemPlan {
  id: string;
  anioFRBA: AnioFRBA;
  modalidad: Modalidad;
  /** ids de correlativas para cursar (cursadas y aprobadas). */
  requiere: string[];
}

export interface UbicacionAnio {
  anioFRBA: AnioFRBA;
  anuales: string[];
  c1: string[];
  c2: string[];
  /** Ids cuyo cuatrimestre se eligió automáticamente. */
  automaticos: string[];
}

/** Items del plan con la modalidad elegida por el usuario (o la por defecto). */
export function itemsPlan(plan: Plan, u: EstadoUsuario): ItemPlan[] {
  const materias = plan.materias.map((m) => {
    const elegida = u.modalidades?.[m.id];
    const modalidad = m.modalidades.find((x) => x.duracion === elegida) ?? m.modalidades[0];
    return {
      id: m.id,
      anioFRBA: m.anioFRBA,
      modalidad,
      requiere: [...m.correlativas.cursar.cursadas, ...m.correlativas.cursar.aprobadas],
    };
  });
  const espacios = plan.espaciosElectivos.map((s) => {
    const c = plan.categoriasElectivas[s.categoria].correlativas.cursar;
    return {
      id: s.id,
      anioFRBA: s.anioFRBA,
      modalidad: { duracion: 'C' as const, horasSemanales: s.horasPlan * 2, horasTotales: s.horasPlan * 32 },
      requiere: [...c.cursadas, ...c.aprobadas],
    };
  });
  return [...materias, ...espacios];
}

/**
 * Reparte las materias de cada año entre anuales, 1° y 2° cuatrimestre.
 * - Anuales y 1C/2C fijos (en el plan o elegidos por el usuario) se respetan.
 * - Una cuatrimestral que depende de otra cuatrimestral del mismo año va al 2C, y esa al 1C.
 * - El resto se reparte equilibrando las horas semanales de cada cuatrimestre.
 */
export function ubicarPlan(plan: Plan, u: EstadoUsuario): UbicacionAnio[] {
  const items = itemsPlan(plan, u);
  const anios: AnioFRBA[] = [1, 2, 3, 4, 5];

  return anios.map((anio) => {
    const delAnio = items.filter((i) => i.anioFRBA === anio);
    const res: UbicacionAnio = { anioFRBA: anio, anuales: [], c1: [], c2: [], automaticos: [] };
    const horas = { c1: 0, c2: 0 };
    const poner = (i: ItemPlan, c: 'c1' | 'c2') => {
      res[c].push(i.id);
      horas[c] += i.modalidad.horasSemanales ?? 0;
    };

    const cuatris = delAnio.filter((i) => i.modalidad.duracion !== 'anual');
    const cuatriIds = new Set(cuatris.map((i) => i.id));
    const auto: ItemPlan[] = [];

    for (const i of delAnio) {
      const d = i.modalidad.duracion;
      const fijo = u.cuatrimestres?.[i.id];
      if (d === 'anual') res.anuales.push(i.id);
      else if (fijo) poner(i, fijo === '1C' ? 'c1' : 'c2');
      else if (d === '1C') poner(i, 'c1');
      else if (d === '2C') poner(i, 'c2');
      else auto.push(i);
    }

    const dependeDeMismoAnio = (i: ItemPlan) => i.requiere.some((r) => cuatriIds.has(r));
    const esPreviaDeMismoAnio = (i: ItemPlan) => cuatris.some((o) => o.requiere.includes(i.id));

    const restantes: ItemPlan[] = [];
    for (const i of auto) {
      if (dependeDeMismoAnio(i)) poner(i, 'c2');
      else if (esPreviaDeMismoAnio(i)) poner(i, 'c1');
      else restantes.push(i);
    }
    restantes
      .sort((a, b) => (b.modalidad.horasSemanales ?? 0) - (a.modalidad.horasSemanales ?? 0))
      .forEach((i) => poner(i, horas.c1 <= horas.c2 ? 'c1' : 'c2'));

    res.automaticos = auto.map((i) => i.id);
    return res;
  });
}
