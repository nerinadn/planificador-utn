import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { plan } from '../domain/plan';
import { asignacionElectivas, type EstadoMateria, type EstadoUsuario } from '../domain/estado';
import { disponiblesParaCursar, finalesDisponibles, nivelId } from '../domain/correlatividades';
import { calcularProgreso, type Progreso } from '../domain/progreso';
import { normalizarHorarios, type EstadoHorarios } from '../domain/horarios';
import { planificadorVacio, type EstadoPlanificador } from '../domain/planificador';
import type { Nivel } from '../domain/estado';
import { cargarEstado, guardarEstado } from '../lib/storage';
import { info } from './catalogo';

interface Derivados {
  asignacion: Record<string, string | null>;
  /** Ids (materias, espacios, electivas) que se pueden cursar el próximo cuatrimestre. */
  cursables: Set<string>;
  /** Ids con final disponible. */
  rendibles: Set<string>;
  progreso: Progreso;
  nivel: (id: string) => Nivel;
}

interface Ctx extends Derivados {
  estado: EstadoUsuario;
  reemplazarEstado: (u: EstadoUsuario) => void;
  setMateria: (id: string, e: EstadoMateria) => void;
  asignarElectiva: (espacioId: string, electivaId: string | null) => void;
  horarios: EstadoHorarios;
  setHorarios: (f: (h: EstadoHorarios) => EstadoHorarios) => void;
  planificador: EstadoPlanificador;
  setPlanificador: (f: (p: EstadoPlanificador) => EstadoPlanificador) => void;
  seleccion: string | null;
  seleccionar: (id: string | null) => void;
}

const AppCtx = createContext<Ctx | null>(null);

function conClave<T>(obj: Record<string, T> | undefined, k: string, v: T | null): Record<string, T> {
  const r = { ...(obj ?? {}) };
  if (v == null) delete r[k];
  else r[k] = v;
  return r;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [estado, setEstado] = useState<EstadoUsuario>(() => cargarEstado(plan));
  // Selección inicial desde la URL (#pestana/id)
  const [seleccion, seleccionar] = useState<string | null>(() => {
    const sel = location.hash.slice(1).split('/')[1];
    return sel && info(sel).nombre !== sel ? sel : null;
  });

  useEffect(() => guardarEstado(estado), [estado]);

  // Selección desde un # que cambia con la app abierta.
  useEffect(() => {
    const alCambiar = () => {
      const sel = location.hash.slice(1).split('/')[1];
      seleccionar(sel && info(sel).nombre !== sel ? sel : null);
    };
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, []);

  const derivados = useMemo<Derivados>(() => {
    const asignacion = asignacionElectivas(plan, estado);
    const d = disponiblesParaCursar(plan, estado);
    return {
      asignacion,
      cursables: new Set([...d.materias, ...d.espacios, ...d.electivas]),
      rendibles: new Set(finalesDisponibles(plan, estado)),
      progreso: calcularProgreso(plan, estado),
      nivel: (id: string) => nivelId(plan, estado, id, asignacion),
    };
  }, [estado]);

  const horarios = useMemo(() => normalizarHorarios(estado.horarios), [estado.horarios]);
  const planificador = useMemo(() => estado.planificador ?? planificadorVacio(), [estado.planificador]);

  const value: Ctx = {
    ...derivados,
    estado,
    reemplazarEstado: setEstado,
    setMateria: (id, e) =>
      setEstado((u) => {
        const materias = { ...u.materias };
        if (e.estado === 'pendiente') delete materias[id];
        else materias[id] = e;
        return { ...u, materias };
      }),
    asignarElectiva: (esp, el) =>
      setEstado((u) => {
        // Una electiva solo puede ocupar un espacio: si estaba en otro, se libera.
        const asig = Object.fromEntries(Object.entries(u.electivasAsignadas).filter(([, v]) => v !== el));
        return { ...u, electivasAsignadas: conClave(asig, esp, el) };
      }),
    horarios,
    setHorarios: (f) => setEstado((u) => ({ ...u, horarios: f(normalizarHorarios(u.horarios)) })),
    planificador,
    setPlanificador: (f) => setEstado((u) => ({ ...u, planificador: f(u.planificador ?? planificadorVacio()) })),
    seleccion,
    seleccionar,
  };

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp() {
  const c = useContext(AppCtx);
  if (!c) throw new Error('useApp fuera de AppProvider');
  return c;
}
