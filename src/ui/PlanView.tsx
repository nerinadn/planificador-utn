import { useApp } from './AppContext';
import { estadoDe } from '../domain/estado';
import { ANIOS, info, porAnio, resumenEstado, textoHoras, tipoDuracion } from './catalogo';
import { ProgresoPanel } from './ProgresoPanel';

const ETIQUETA_DURACION = { anual: 'anual', cuatrimestral: 'cuatrimestral', flexible: 'cuatrimestral o anual' };

/** Tarjeta de una materia o espacio electivo en la vista del plan. */
export function MateriaCard({ id }: { id: string }) {
  const { estado, asignacion, nivel, cursables, rendibles, seleccion, seleccionar } = useApp();
  const i = info(id);
  const esEspacio = i.tipo === 'espacio';
  const electivaId = esEspacio ? asignacion[id] : null;
  const idEstado = esEspacio ? electivaId : id;
  const e = idEstado ? estadoDe(estado, idEstado) : { estado: 'pendiente' as const };
  const n = nivel(id);
  const dur = tipoDuracion(id);
  const horas = textoHoras(id);

  return (
    <button
      type="button"
      className={`card n${n} d-${dur} ${seleccion === id ? 'sel' : ''}`}
      onClick={() => seleccionar(seleccion === id ? null : id)}
      aria-pressed={seleccion === id}
    >
      <span className="card-nombre">{esEspacio && electivaId ? info(electivaId).nombre : i.nombre}</span>
      {esEspacio && <span className="card-sub">{electivaId ? i.nombre : 'Elegí una electiva'}</span>}
      <span className="card-pie">
        <span className={`badge e-${e.estado}`}>{resumenEstado(e)}</span>
        {n === 0 && cursables.has(id) && <span className="pill ok">podés cursar</span>}
        {rendibles.has(idEstado ?? '') && <span className="pill ok">podés rendir</span>}
      </span>
      <span className="card-pie">
        <span className="pill">{ETIQUETA_DURACION[dur]}</span>
        {horas && <span className="horas">{horas}</span>}
      </span>
    </button>
  );
}

export function PlanView() {
  return (
    <div className="plan">
      <ProgresoPanel />
      <p className="muted nota-plan">
        Las materias se muestran por año. La modalidad (cuatrimestral o anual) y el cuatrimestre se eligen al planificar.
      </p>
      {ANIOS.map((a) => (
        <section key={a} className={`anio a${a}`}>
          <h2>{a}° año</h2>
          <div className="grilla-anio">
            {porAnio(a).map((id) => (
              <MateriaCard key={id} id={id} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
