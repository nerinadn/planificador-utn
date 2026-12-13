import { useEffect, useRef, useState } from 'react';
import { plan } from './domain/plan';
import { estadoVacio } from './domain/estado';
import { AppProvider, useApp } from './ui/AppContext';
import { PlanView } from './ui/PlanView';
import { MapaView } from './ui/MapaView';
import { QueSigue } from './ui/QueSigue';
import { Detalle } from './ui/Detalle';
import { RevisionPlan } from './ui/RevisionPlan';
import { HorariosView } from './ui/HorariosView';
import { PlanificadorView } from './ui/PlanificadorView';
import { aplicarTema, cargarTema, descargarJSON, interpretarImportacion, type Tema } from './lib/storage';

const PESTANAS = [
  { id: 'plan', nombre: 'Plan' },
  { id: 'mapa', nombre: 'Mapa' },
  { id: 'sigue', nombre: 'Qué sigue' },
  { id: 'horarios', nombre: 'Horarios' },
  { id: 'planificar', nombre: 'Planificar' },
  { id: 'datos', nombre: 'Datos' },
] as const;
type Pestana = (typeof PESTANAS)[number]['id'];

function Menu() {
  const { estado, reemplazarEstado } = useApp();
  const [tema, setTema] = useState<Tema>(cargarTema);
  const archivo = useRef<HTMLInputElement>(null);

  useEffect(() => aplicarTema(tema), [tema]);

  const importar = async (f: File) => {
    const r = interpretarImportacion(plan, await f.text());
    if (!r.ok) {
      alert(`No se pudo importar:\n- ${r.errores.join('\n- ')}`);
      return;
    }
    if (confirm('Esto reemplaza todo tu estado actual por el del archivo. ¿Seguir?')) reemplazarEstado(r.estado);
  };

  return (
    <details className="menu">
      <summary aria-label="Menú">☰</summary>
      <div className="menu-panel">
        <label>
          Tema
          <select value={tema} onChange={(e) => setTema(e.target.value as Tema)}>
            <option value="auto">Automático</option>
            <option value="claro">Claro</option>
            <option value="oscuro">Oscuro</option>
          </select>
        </label>
        <button type="button" onClick={() => descargarJSON(estado)}>
          Exportar JSON
        </button>
        <button type="button" onClick={() => archivo.current?.click()}>
          Importar JSON
        </button>
        <input
          ref={archivo}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importar(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="peligro"
          onClick={() => confirm('¿Borrar todo tu estado? Exportalo antes si lo querés guardar.') && reemplazarEstado(estadoVacio())}
        >
          Borrar todo
        </button>
      </div>
    </details>
  );
}

function Layout() {
  const { progreso, seleccion } = useApp();
  // URL: #pestana o #pestana/idSeleccionado (permite links directos a una materia)
  const [pestana, setPestana] = useState<Pestana>(() => {
    const h = location.hash.slice(1).split('/')[0];
    return (PESTANAS.find((p) => p.id === h)?.id ?? 'plan') as Pestana;
  });

  useEffect(() => {
    history.replaceState(null, '', `#${pestana}${seleccion ? `/${seleccion}` : ''}`);
  }, [pestana, seleccion]);

  // Si el # cambia con la app abierta (link directo, atrás/adelante), seguirlo.
  useEffect(() => {
    const alCambiar = () => {
      const h = location.hash.slice(1).split('/')[0];
      const p = PESTANAS.find((x) => x.id === h);
      if (p) setPestana(p.id as Pestana);
    };
    window.addEventListener('hashchange', alCambiar);
    return () => window.removeEventListener('hashchange', alCambiar);
  }, []);

  // En pantallas angostas la barra de pestañas se desplaza: mantener visible la activa.
  useEffect(() => {
    document.querySelector('.tabs .activa')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [pestana]);

  return (
    <div className={`app ${seleccion ? 'con-detalle' : ''}`}>
      <header className="top">
        <div className="titulo">
          <h1>ISI 2023 · FRBA</h1>
          <span className="muted">{progreso.porcentaje.toFixed(0)}% aprobado</span>
        </div>
        <nav className="tabs" aria-label="Secciones">
          {PESTANAS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={pestana === p.id ? 'activa' : ''}
              aria-current={pestana === p.id ? 'page' : undefined}
              onClick={() => setPestana(p.id)}
            >
              {p.nombre}
            </button>
          ))}
        </nav>
        <Menu />
      </header>
      <div className="cuerpo">
        <main>
          {pestana === 'plan' && <PlanView />}
          {pestana === 'mapa' && <MapaView />}
          {pestana === 'sigue' && <QueSigue />}
          {pestana === 'horarios' && <HorariosView />}
          {pestana === 'planificar' && <PlanificadorView />}
          {pestana === 'datos' && <RevisionPlan />}
        </main>
        <Detalle />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Layout />
    </AppProvider>
  );
}
