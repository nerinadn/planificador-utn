import { useApp } from './AppContext';
import { estadoDe } from '../domain/estado';
import { itemsPlan } from '../domain/ubicacion';
import { plan } from '../domain/plan';
import { info, resumenEstado } from './catalogo';
import { ProgresoPanel } from './ProgresoPanel';

/** Tarjeta de una materia o espacio electivo en la vista del plan. */
export function MateriaCard({ id, anual = false, flexible = false }: { id: string; anual?: boolean; flexible?: boolean }) {
  const { estado, asignacion, nivel, cursables, rendibles, seleccion, seleccionar } = useApp();
  const i = info(id);
  const esEspacio = i.tipo === 'espacio';
  const electivaId = esEspacio ? asignacion[id] : null;
  const idEstado = esEspacio ? electivaId : id;
  const e = idEstado ? estadoDe(estado, idEstado) : { estado: 'pendiente' as const };
  const n = nivel(id);
  const item = itemsPlan(plan).find((x) => x.id === id);
  const horas = flexible
    ? item?.modalidades.map((m) => `${m.horasSemanales} h ${m.duracion === 'anual' ? 'anual' : 'cuatr.'}`).join(' o ')
    : item?.modalidad.horasSemanales != null
      ? `${item.modalidad.horasSemanales} h`
      : null;

  return (
    <button
      type="button"
      className={`card n${n} ${anual ? 'anual' : ''} ${flexible ? 'flexible' : ''} ${seleccion === id ? 'sel' : ''}`}
      onClick={() => seleccionar(seleccion === id ? null : id)}
      aria-pressed={seleccion === id}
    >
      <span className="card-nombre">
        {esEspacio ? (electivaId ? info(electivaId).nombre : i.nombre) : i.nombre}
      </span>
      {esEspacio && <span className="card-sub">{electivaId ? i.nombre : 'Elegí una electiva'}</span>}
      <span className="card-pie">
        <span className={`badge e-${e.estado}`}>{resumenEstado(e)}</span>
        {n === 0 && cursables.has(id) && <span className="pill ok">podés cursar</span>}
        {rendibles.has(idEstado ?? '') && <span className="pill ok">podés rendir</span>}
        {anual && <span className="pill">anual</span>}
        {flexible && <span className="pill">cuatrimestral o anual</span>}
        {horas != null && <span className="horas">{horas}</span>}
      </span>
    </button>
  );
}

export function PlanView() {
  const { ubicacion } = useApp();
  const items = itemsPlan(plan);
  const horas = (ids: string[]) => ids.reduce((s, id) => s + (items.find((x) => x.id === id)?.modalidad.horasSemanales ?? 0), 0);

  return (
    <div className="plan">
      <ProgresoPanel />
      {ubicacion.map((a) => (
        <section key={a.anioFRBA} className={`anio a${a.anioFRBA}`}>
          <h2>{a.anioFRBA}° año</h2>
          <div className="cuatris">
            {a.anuales.length > 0 && (
              <div className="anuales">
                {a.anuales.map((id) => (
                  <MateriaCard key={id} id={id} anual />
                ))}
              </div>
            )}
            {a.flexibles.length > 0 && (
              <div className="anuales flexibles">
                <p className="muted nota-flex">Cuatrimestrales o anuales: la modalidad se elige al planificar.</p>
                {a.flexibles.map((id) => (
                  <MateriaCard key={id} id={id} flexible />
                ))}
              </div>
            )}
            {(['c1', 'c2'] as const).map((c) => (
              <div key={c} className="col">
                <h3>
                  {c === 'c1' ? '1°' : '2°'} cuatrimestre
                  <span className="muted"> · {horas([...a.anuales, ...a[c]])} h/sem</span>
                </h3>
                {a[c].map((id) => (
                  <MateriaCard key={id} id={id} />
                ))}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
