import { useMemo, useState } from 'react';
import { plan } from '../domain/plan';
import { disponiblesParaCursar, finalesDisponibles } from '../domain/correlatividades';
import { estadoDe } from '../domain/estado';
import { useApp } from './AppContext';
import { info, resumenEstado } from './catalogo';

function Fila({ id, detalle }: { id: string; detalle?: string }) {
  const { seleccionar, seleccion } = useApp();
  const i = info(id);
  return (
    <li>
      <button type="button" className={`fila-btn ${seleccion === id ? 'sel' : ''}`} onClick={() => seleccionar(id)}>
        <span>{i.nombre}</span>
        <small className="muted">{detalle ?? (i.anioFRBA ? `${i.anioFRBA}° año` : '')}</small>
      </button>
    </li>
  );
}

export function QueSigue() {
  const { estado, asignacion } = useApp();
  const [contarCursando, setContarCursando] = useState(true);

  const d = useMemo(
    () => disponiblesParaCursar(plan, estado, { cursandoCuentaComoRegular: contarCursando }),
    [estado, contarCursando],
  );
  const finales = useMemo(() => finalesDisponibles(plan, estado), [estado]);
  const cursando = Object.entries(estado.materias)
    .filter(([, e]) => e.estado === 'cursando')
    .map(([id]) => id);
  const regulares = Object.entries(estado.materias)
    .filter(([, e]) => e.estado === 'regular')
    .map(([id]) => id)
    .filter((id) => !finales.includes(id));

  const porAnio = [...d.materias].sort((a, b) => (info(a).anioFRBA ?? 0) - (info(b).anioFRBA ?? 0));

  return (
    <div className="que-sigue">
      <section>
        <h2>Podés cursar el próximo cuatrimestre</h2>
        <label className="check">
          <input type="checkbox" checked={contarCursando} onChange={(e) => setContarCursando(e.target.checked)} />
          Suponer que regularizo lo que estoy cursando
        </label>
        {porAnio.length === 0 && d.espacios.length === 0 ? (
          <p className="muted">Nada por ahora.</p>
        ) : (
          <ul className="lista">
            {porAnio.map((id) => (
              <Fila key={id} id={id} />
            ))}
            {d.espacios.map((id) => (
              <Fila key={id} id={id} detalle={`${info(id).anioFRBA}° año · ${d.electivas.filter((e) => plan.electivas.find((x) => x.id === e)?.categoria === plan.espaciosElectivos.find((s) => s.id === id)?.categoria).length} electivas habilitadas`} />
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2>Finales que podés rendir</h2>
        {finales.length === 0 ? (
          <p className="muted">Ninguno por ahora.</p>
        ) : (
          <ul className="lista">
            {finales.map((id) => (
              <Fila key={id} id={id} detalle={resumenEstado(estadoDe(estado, id))} />
            ))}
          </ul>
        )}
        {regulares.length > 0 && (
          <>
            <h3>Regulares que todavía no podés rendir</h3>
            <ul className="lista">
              {regulares.map((id) => (
                <Fila key={id} id={id} detalle="faltan correlativas aprobadas" />
              ))}
            </ul>
          </>
        )}
      </section>

      {cursando.length > 0 && (
        <section>
          <h2>Cursando</h2>
          <ul className="lista">
            {cursando.map((id) => {
              const esp = Object.entries(asignacion).find(([, v]) => v === id)?.[0];
              return <Fila key={id} id={id} detalle={esp ? info(esp).nombre : undefined} />;
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
