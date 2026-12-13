/**
 * Tipos del plan de estudios (espejo de src/data/plan-2023.json).
 * Ver "convenciones" dentro del JSON para el significado de cada campo.
 */

/** anual, 1° cuatrimestre, 2° cuatrimestre, o cuatrimestral sin cuatrimestre fijo. */
export type Duracion = 'anual' | '1C' | '2C' | 'C';

export type TipoMateria = 'obligatoria' | 'integradora' | 'electiva';

export type CategoriaElectiva = '3-4' | '5';

export type AnioFRBA = 1 | 2 | 3 | 4 | 5;

export interface Modalidad {
  duracion: Duracion;
  /** Horas cátedra por semana mientras se cursa. null si la fuente no lo define (PPS). */
  horasSemanales: number | null;
  /** Horas cátedra totales. */
  horasTotales: number | null;
}

/** Requisitos expresados como ids de materias del plan. */
export interface Requisitos {
  /** Deben estar regularizadas (cursada firmada) o aprobadas. */
  cursadas: string[];
  /** Deben tener el final aprobado. */
  aprobadas: string[];
  /**
   * Si es true, se requieren aprobadas todas las demás asignaturas y espacios electivos del plan,
   * salvo la PPS (Proyecto Final: "aprobar todas las asignaturas previas").
   */
  todasLasPrevias?: boolean;
  /**
   * Solo en `rendir`: se evalúa tal como está escrito (cursadas = regularizadas).
   * Sin este flag, para rendir se exigen aprobadas todas las correlativas.
   */
  literal?: boolean;
}

export interface Correlativas {
  cursar: Requisitos;
  rendir: Requisitos;
}

export interface Materia {
  id: string;
  /** Número de orden de la Ordenanza 1877 / PDF de correlativas. null para PPS. */
  numero: number | null;
  nombre: string;
  /** Nombre abreviado para el mapa y vistas compactas. */
  nombreCorto: string;
  /** Año en que la ubica la página de FRBA (se usa para las vistas). */
  anioFRBA: AnioFRBA;
  /** Nivel de la ordenanza (PDF de correlativas). */
  nivelOrdenanza: AnioFRBA | null;
  tipo: Exclude<TipoMateria, 'electiva'>;
  /** La primera es la modalidad por defecto. */
  modalidades: Modalidad[];
  /** Solo PPS: horas reloj totales. */
  horasRelojTotales?: number;
  correlativas: Correlativas;
  /** Texto literal del PDF de correlativas (Proyecto Final, PPS). */
  condicionesEspeciales: string[];
  programaUrl: string;
  /**
   * Si el programa prevé aprobación directa (promoción, sin final): la cita del programa.
   * Ausente = el programa no la menciona.
   */
  aprobacionDirecta?: string;
  /** Campos supuestos que hay que confirmar. */
  aConfirmar?: string[];
}

export interface Electiva {
  id: string;
  nombre: string;
  categoria: CategoriaElectiva;
  tipo: 'electiva';
  modalidades: Modalidad[];
  correlativas: Correlativas;
  programaUrl: string;
}

/** Lugar genérico del plan ("Electiva 5° nivel (2)") que luego se reemplaza por una electiva concreta. */
export interface EspacioElectivo {
  id: string;
  nombre: string;
  nombreCorto: string;
  anioFRBA: AnioFRBA;
  categoria: CategoriaElectiva;
  /** Horas cátedra semanales equivalentes anuales (como las publica FRBA). */
  horasPlan: number;
}

export interface ElectivasRequeridas {
  anioFRBA: AnioFRBA;
  categoria: CategoriaElectiva;
  cantidad: number;
  horasPlan: number;
}

export interface Plan {
  meta: {
    carrera: string;
    plan: string;
    ordenanza: string;
    facultad: string;
    revisado: string;
    fuentes: Record<string, string>;
    convenciones: Record<string, string>;
    electivasRequeridas: ElectivasRequeridas[];
  };
  materias: Materia[];
  espaciosElectivos: EspacioElectivo[];
  categoriasElectivas: Record<CategoriaElectiva, { nombre: string; correlativas: Correlativas }>;
  electivas: Electiva[];
}
