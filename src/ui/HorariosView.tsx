import { useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from './AppContext';
import { plan } from '../domain/plan';
import { disponiblesParaCursar } from '../domain/correlatividades';
import {
  NOMBRE_DIA,
  aHora,
  calcularMetricas,
  claveDe,
  generarCombinaciones,
  nuevoId,
  type Comision,
  type EstadoHorarios,
  SEDES,
  TURNOS,
  type Metricas,
  type Sede,
  type Turno,
} from '../domain/horarios';
import { info } from './catalogo';
import { EditorComision } from './EditorComision';
import { ORIGEN_FRBA, ReferenciaHorarios, precargadas, resumenSedes, referencia } from './ReferenciaHorarios';
import { GrillaBloqueos, GrillaSemanal } from './GrillaSemanal';

const COLORES = 8;

const duracionTexto = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
};

function TextoMetricas({ m }: { m: Metricas }) {
  return (
    <span className="metricas">
      <span>
        {m.dias} {m.dias === 1 ? 'día' : 'días'}
      </span>
      <span>{m.huecos ? `${duracionTexto(m.huecos)} de huecos` : 'sin huecos'}</span>
      <span className={m.cambiosSede ? 'warn' : ''}>
        {m.cambiosSede ? `${m.cambiosSede} cambio${m.cambiosSede > 1 ? 's' : ''} de sede en el día` : 'sin cambios de sede'}
      </span>
      {m.superposicion > 0 && <span className="warn">{duracionTexto(m.superposicion)} superpuestos</span>}
    </span>
  );
}

const resumenBloques = (c: Comision) => c.bloques.map((b) => `${NOMBRE_DIA[b.dia].slice(0, 2)} ${aHora(b.inicio)}–${aHora(b.fin)}`).join(' · ');

export function HorariosView() {
  const { estado, horarios, setHorarios } = useApp();
  const set = (cambio: Partial<EstadoHorarios>) => setHorarios((h) => ({ ...h, ...cambio }));
  const setOpciones = (cambio: Partial<EstadoHorarios['opciones']>) => setHorarios((h) => ({ ...h, opciones: { ...h.opciones, ...cambio } }));

  // Solo se ofrecen materias y electivas que habilitan las correlativas (lo que cursás cuenta como regularizado).
  const disp = useMemo(() => disponiblesParaCursar(plan, estado), [estado]);
  const ofrecidas = useMemo(() => new Set([...disp.materias, ...disp.electivas]), [disp]);
  const elegidas = horarios.materias.filter((id) => ofrecidas.has(id));
  const fuera = horarios.materias.filter((id) => !ofrecidas.has(id));
  const colorDe = (id: string) => Math.max(0, horarios.materias.indexOf(id)) % COLORES;

  // Al elegir una materia sin comisiones se cargan las que publicó FRBA para 2026 (si hay).
  const toggleMateria = (id: string) =>
    setHorarios((h) => {
      if (h.materias.includes(id)) return { ...h, materias: h.materias.filter((x) => x !== id) };
      const nuevas = h.comisiones.some((c) => c.materiaId === id) ? [] : precargadas(id);
      return { ...h, materias: [...h.materias, id], comisiones: [...h.comisiones, ...nuevas] };
    });
  const cargarFRBA = (ids: string[]) =>
    setHorarios((h) => {
      const ya = new Set(h.comisiones.map((c) => c.id));
      return { ...h, comisiones: [...h.comisiones, ...ids.flatMap((id) => precargadas(id)).filter((c) => !ya.has(c.id))] };
    });
  const quitarFRBA = (id: string) =>
    setHorarios((h) => {
      const fijadas = { ...h.opciones.fijadas };
      const quitadas = new Set(h.comisiones.filter((c) => c.materiaId === id && c.origen === ORIGEN_FRBA).map((c) => c.id));
      if (quitadas.has(fijadas[id])) delete fijadas[id];
      return { ...h, comisiones: h.comisiones.filter((c) => !quitadas.has(c.id)), opciones: { ...h.opciones, fijadas } };
    });
  const faltanFRBA = (id: string) => {
    const ya = new Set(horarios.comisiones.map((c) => c.id));
    return precargadas(id).filter((c) => !ya.has(c.id)).length;
  };
  const toggleEn = <T,>(lista: T[], x: T) => (lista.includes(x) ? lista.filter((y) => y !== x) : [...lista, x]);

  const resultado = useMemo(
    () => generarCombinaciones(elegidas, horarios.comisiones, horarios.bloqueos, horarios.opciones),
    [elegidas.join(','), horarios.comisiones, horarios.bloqueos, horarios.opciones],
  );
  const [indice, setIndice] = useState(0);
  const [favVista, setFavVista] = useState<string | null>(null);
  const total = resultado.combinaciones.length;
  const actual = resultado.combinaciones[Math.min(indice, total - 1)];
  // Al recalcular (fijar, descartar, cambiar opciones) se intenta seguir mostrando la misma combinación;
  // si ya no está (por ejemplo, la descartaste), queda la que ocupa su lugar.
  const vista = useRef<string | null>(null);
  useEffect(() => {
    const i = resultado.combinaciones.findIndex((c) => c.clave === vista.current);
    setIndice((prev) => (i >= 0 ? i : Math.max(0, Math.min(prev, resultado.combinaciones.length - 1))));
  }, [resultado]);
  useEffect(() => {
    vista.current = actual?.clave ?? null;
  }, [actual]);
  const favorita = horarios.favoritas.find((f) => f.id === favVista);
  const comisionesFav = favorita ? favorita.comisiones.map((id) => horarios.comisiones.find((c) => c.id === id)).filter((c): c is Comision => !!c) : [];
  const mostradas = favorita ? comisionesFav : (actual?.comisiones ?? []);
  const claveMostrada = claveDe(mostradas);
  const esFavorita = horarios.favoritas.some((f) => claveDe(f.comisiones.map((id) => ({ id }) as Comision)) === claveMostrada);

  const [editando, setEditando] = useState<{ materia: string; comision?: Comision } | null>(null);
  const guardarComision = (c: Comision) => {
    setHorarios((h) => ({ ...h, comisiones: h.comisiones.some((x) => x.id === c.id) ? h.comisiones.map((x) => (x.id === c.id ? c : x)) : [...h.comisiones, c] }));
    setEditando(null);
  };
  const borrarComision = (c: Comision) => {
    if (!confirm(`¿Borrar la comisión ${c.codigo} de ${info(c.materiaId).nombre}?`)) return;
    setHorarios((h) => {
      const fijadas = { ...h.opciones.fijadas };
      if (fijadas[c.materiaId] === c.id) delete fijadas[c.materiaId];
      return { ...h, comisiones: h.comisiones.filter((x) => x.id !== c.id), opciones: { ...h.opciones, fijadas } };
    });
  };
  // Selección de varias comisiones para quitarlas juntas (shift+clic selecciona un rango).
  const [seleccion, setSeleccion] = useState<Set<string>>(new Set());
  const ultimoClic = useRef<string | null>(null);
  const toggleSeleccion = (c: Comision, rango: boolean, lista: Comision[]) => {
    // El rango se calcula acá (no dentro de setSeleccion, que corre después de actualizar ultimoClic).
    const marcar = !seleccion.has(c.id);
    const i = lista.findIndex((x) => x.id === c.id);
    const j = rango && ultimoClic.current ? lista.findIndex((x) => x.id === ultimoClic.current) : -1;
    const ids = j >= 0 ? lista.slice(Math.min(i, j), Math.max(i, j) + 1).map((x) => x.id) : [c.id];
    ultimoClic.current = c.id;
    setSeleccion((s) => {
      const n = new Set(s);
      for (const id of ids) (marcar ? n.add(id) : n.delete(id));
      return n;
    });
  };
  const quitarSeleccionadas = (materia: string) => {
    const ids = new Set(horarios.comisiones.filter((c) => c.materiaId === materia && seleccion.has(c.id)).map((c) => c.id));
    if (!ids.size || !confirm(`¿Quitar ${ids.size} comisi${ids.size === 1 ? 'ón' : 'ones'} de ${info(materia).nombre}?`)) return;
    setHorarios((h) => {
      const fijadas = { ...h.opciones.fijadas };
      if (ids.has(fijadas[materia])) delete fijadas[materia];
      return { ...h, comisiones: h.comisiones.filter((c) => !ids.has(c.id)), opciones: { ...h.opciones, fijadas } };
    });
    setSeleccion((s) => new Set([...s].filter((id) => !ids.has(id))));
  };
  const toggleFijar = (c: Comision) => {
    const fijadas = { ...horarios.opciones.fijadas };
    if (fijadas[c.materiaId] === c.id) delete fijadas[c.materiaId];
    else fijadas[c.materiaId] = c.id;
    setOpciones({ fijadas });
  };

  const sup = horarios.opciones.superposicion;
  const materiasOfrecidas = disp.materias;
  const electivasOfrecidas = disp.electivas;

  return (
    <div className="horarios">
      <p className="muted intro">
        Elegí las materias del próximo cuatrimestre y marcá cuándo no podés cursar. Al elegir una materia se cargan las comisiones que publicó FRBA para 2026
        (podés quitarlas, editarlas o agregar las tuyas). El combinador arma todas las combinaciones posibles y las ordena por menos días, menos huecos y sin
        cambiar de sede el mismo día.
      </p>

      <section className="paso">
        <h2>1. Materias</h2>
        <p className="muted">Solo aparecen las que habilitan tus correlativas (lo que estás cursando cuenta como regularizado).</p>
        <div className="chips-materias">
          {materiasOfrecidas.map((id) => (
            <ChipMateria key={id} id={id} activa={horarios.materias.includes(id)} color={colorDe(id)} n={horarios.comisiones.filter((c) => c.materiaId === id).length} onClick={() => toggleMateria(id)} />
          ))}
          {materiasOfrecidas.length === 0 && <p className="muted">No hay materias obligatorias habilitadas.</p>}
        </div>
        {electivasOfrecidas.length > 0 && (
          <details className="electivas-horario" open={elegidas.some((id) => id.startsWith('el-'))}>
            <summary>Electivas habilitadas ({electivasOfrecidas.length})</summary>
            <div className="chips-materias">
              {electivasOfrecidas.map((id) => (
                <ChipMateria key={id} id={id} activa={horarios.materias.includes(id)} color={colorDe(id)} n={horarios.comisiones.filter((c) => c.materiaId === id).length} onClick={() => toggleMateria(id)} />
              ))}
            </div>
          </details>
        )}
        {fuera.length > 0 && (
          <p className="warn">
            Ya no están habilitadas y no se usan: {fuera.map((id) => info(id).nombre).join(', ')}.{' '}
            <button type="button" className="link" onClick={() => set({ materias: elegidas })}>
              Quitarlas
            </button>
          </p>
        )}
      </section>

      <section className="paso">
        <h2>2. Comisiones</h2>
        {elegidas.length === 0 && <p className="muted">Elegí al menos una materia.</p>}
        {elegidas.length > 0 && (
          <p className="muted chico">
            Las de FRBA 2026 tienen las horas de la tabla de módulos de FRBA (módulo 0: 7:45, 13:30 o 18:15 según el turno; 45 min cada uno). Confirmalas en el
            SIU Guaraní al inscribirte.{' '}
            {elegidas.some((id) => faltanFRBA(id) > 0) && (
              <button type="button" className="link" onClick={() => cargarFRBA(elegidas)}>
                Cargar las de FRBA 2026 que falten
              </button>
            )}
          </p>
        )}
        {elegidas.map((id) => {
          const coms = horarios.comisiones.filter((c) => c.materiaId === id);
          const nFRBA = coms.filter((c) => c.origen === ORIGEN_FRBA).length;
          const faltan = faltanFRBA(id);
          return (
            <div key={id} className="materia-comisiones">
              <h3>
                <span className={`punto m${colorDe(id)}`} /> {info(id).nombre}
              </h3>
              <ReferenciaHorarios id={id} />
              {coms.length === 0 && <p className="muted">Sin comisiones cargadas{precargadas(id).length === 0 ? ' (FRBA no publicó comisiones 2026 de esta materia).' : '.'}</p>}
              {(faltan > 0 || nFRBA > 0) && (
                <p className="acciones-frba">
                  {faltan > 0 && (
                    <button type="button" className="link" onClick={() => cargarFRBA([id])}>
                      + Cargar {faltan === precargadas(id).length ? `las ${faltan}` : `${faltan} más`} de FRBA 2026
                    </button>
                  )}
                  {nFRBA > 0 && (
                    <button type="button" className="link" onClick={() => quitarFRBA(id)}>
                      Quitar las {nFRBA} de FRBA 2026
                    </button>
                  )}
                </p>
              )}
              {coms.length > 1 && (
                <div className="barra-seleccion">
                  {(() => {
                    const n = coms.filter((c) => seleccion.has(c.id)).length;
                    const todas = n === coms.length;
                    return (
                      <>
                        <label>
                          <input
                            type="checkbox"
                            checked={todas}
                            ref={(el) => {
                              if (el) el.indeterminate = n > 0 && !todas;
                            }}
                            onChange={() =>
                              setSeleccion((s) => {
                                const x = new Set(s);
                                for (const c of coms) (todas ? x.delete(c.id) : x.add(c.id));
                                return x;
                              })
                            }
                          />{' '}
                          {n ? `${n} seleccionada${n > 1 ? 's' : ''}` : 'Seleccionar'}
                        </label>
                        {n > 0 && (
                          <button type="button" className="peligro" onClick={() => quitarSeleccionadas(id)}>
                            Quitar {n}
                          </button>
                        )}
                        {n === 0 && <span className="muted chico">Marcá las que no querés (shift+clic para un rango) y quitalas juntas.</span>}
                      </>
                    );
                  })()}
                </div>
              )}
              <ul className="lista-comisiones">
                {coms.map((c) =>
                  editando?.comision?.id === c.id ? (
                    <li key={c.id}>
                      <EditorComision materiaId={id} inicial={c} onGuardar={guardarComision} onCancelar={() => setEditando(null)} />
                    </li>
                  ) : (
                    <li key={c.id} className={`${horarios.opciones.fijadas[id] === c.id ? 'fijada' : ''} ${seleccion.has(c.id) ? 'seleccionada' : ''}`}>
                      <input
                        type="checkbox"
                        className="sel-comision"
                        checked={seleccion.has(c.id)}
                        onClick={(e) => {
                          e.preventDefault();
                          toggleSeleccion(c, e.shiftKey, coms);
                        }}
                        onChange={() => {}}
                        aria-label={`Seleccionar ${c.codigo}`}
                      />
                      <div className="info-comision">
                        <strong>{c.codigo}</strong> <span className="muted">· {resumenBloques(c)}</span>
                        <div className="muted chico">
                          {c.sede} · {c.turno}
                          {c.docente ? ` · ${c.docente}` : ''}
                          {c.origen && <span className="pill origen">{c.origen}</span>}
                          {c.nota ? ` · ${c.nota}` : ''}
                        </div>
                      </div>
                      <div className="acciones-fila">
                        <button type="button" className={`icono ${horarios.opciones.fijadas[id] === c.id ? 'activo' : ''}`} onClick={() => toggleFijar(c)} title="Fijar: usar solo esta comisión" aria-pressed={horarios.opciones.fijadas[id] === c.id}>
                          📌
                        </button>
                        <button type="button" className="icono" onClick={() => setEditando({ materia: id, comision: c })} title="Editar" aria-label={`Editar ${c.codigo}`}>
                          ✎
                        </button>
                        <button type="button" className="icono" onClick={() => borrarComision(c)} title="Borrar" aria-label={`Borrar ${c.codigo}`}>
                          🗑
                        </button>
                      </div>
                    </li>
                  ),
                )}
              </ul>
              {editando?.materia === id && !editando.comision ? (
                <EditorComision materiaId={id} onGuardar={guardarComision} onCancelar={() => setEditando(null)} />
              ) : (
                <button type="button" className="link" onClick={() => setEditando({ materia: id })}>
                  + Agregar comisión
                </button>
              )}
            </div>
          );
        })}
      </section>

      <section className="paso">
        <h2>3. Cuándo no podés cursar</h2>
        <p className="muted">Tocá las franjas de trabajo, traslados u otras actividades (con mouse podés arrastrar).</p>
        <GrillaBloqueos bloqueos={horarios.bloqueos} onChange={(bloqueos) => set({ bloqueos })} />
        {horarios.bloqueos.length > 0 && (
          <button type="button" className="link" onClick={() => confirm('¿Borrar todas las franjas bloqueadas?') && set({ bloqueos: [] })}>
            Limpiar franjas
          </button>
        )}
      </section>

      <section className="paso">
        <h2>4. Opciones</h2>
        <fieldset className="opciones">
          <legend>Superposición entre clases</legend>
          <label>
            <input type="radio" name="sup" checked={sup.tipo === 'ninguna'} onChange={() => setOpciones({ superposicion: { tipo: 'ninguna' } })} /> Sin superposición
          </label>
          <label>
            <input type="radio" name="sup" checked={sup.tipo === 'hasta'} onChange={() => setOpciones({ superposicion: { tipo: 'hasta', minutos: sup.tipo === 'hasta' ? sup.minutos : 15 } })} /> Hasta{' '}
            <input
              type="number"
              min={0}
              step={5}
              className="minutos"
              value={sup.tipo === 'hasta' ? sup.minutos : 15}
              disabled={sup.tipo !== 'hasta'}
              onChange={(e) => setOpciones({ superposicion: { tipo: 'hasta', minutos: Math.max(0, Number(e.target.value) || 0) } })}
            />{' '}
            minutos
          </label>
          <label>
            <input type="radio" name="sup" checked={sup.tipo === 'sinLimite'} onChange={() => setOpciones({ superposicion: { tipo: 'sinLimite' } })} /> Sin límite
          </label>
        </fieldset>
        <div className="opciones">
          <label>
            <input type="checkbox" checked={horarios.opciones.diaLibre} onChange={(e) => setOpciones({ diaLibre: e.target.checked })} /> Quiero un día libre (de lunes a viernes)
          </label>
          <label>
            <input type="checkbox" checked={horarios.opciones.sinSabados} onChange={(e) => setOpciones({ sinSabados: e.target.checked })} /> No cursar los sábados
          </label>
          <label>
            <input type="checkbox" checked={horarios.opciones.sinCambioSede} onChange={(e) => setOpciones({ sinCambioSede: e.target.checked })} /> No cambiar de sede en el mismo día
            <span className="muted chico"> (Medrano ↔ Campus; virtual y Medrano/Campus no cuentan)</span>
          </label>
          <fieldset className="filtros">
            <legend>Turnos {horarios.opciones.turnos.length === 0 && <span className="muted">(todos)</span>}</legend>
            {TURNOS.map((t) => (
              <label key={t}>
                <input type="checkbox" checked={horarios.opciones.turnos.includes(t)} onChange={() => setOpciones({ turnos: toggleEn<Turno>(horarios.opciones.turnos, t) })} /> {t[0].toUpperCase() + t.slice(1)}
              </label>
            ))}
          </fieldset>
          <fieldset className="filtros">
            <legend>Sedes {horarios.opciones.sedes.length === 0 && <span className="muted">(todas)</span>}</legend>
            {SEDES.map((s) => (
              <label key={s}>
                <input type="checkbox" checked={horarios.opciones.sedes.includes(s)} onChange={() => setOpciones({ sedes: toggleEn<Sede>(horarios.opciones.sedes, s) })} /> {s}
              </label>
            ))}
          </fieldset>
          {horarios.opciones.descartadas.length > 0 && (
            <button type="button" className="link" onClick={() => setOpciones({ descartadas: [] })}>
              Restaurar {horarios.opciones.descartadas.length} descartada{horarios.opciones.descartadas.length > 1 ? 's' : ''}
            </button>
          )}
        </div>
      </section>

      <section className="paso resultados">
        <h2>5. Combinaciones</h2>
        {favorita ? (
          <div className="barra-resultado">
            <span>
              Viendo la favorita <strong>{favorita.nombre}</strong>
            </span>
            <button type="button" onClick={() => setFavVista(null)}>
              Volver a las combinaciones
            </button>
          </div>
        ) : (
          <EstadoResultado elegidas={elegidas} resultado={resultado} />
        )}

        {!favorita && actual && (
          <div className="barra-resultado">
            <div className="nav-comb">
              <button type="button" onClick={() => setIndice((i) => Math.max(0, i - 1))} disabled={indice === 0} aria-label="Anterior">
                ◀
              </button>
              <span>
                <strong>{Math.min(indice, total - 1) + 1}</strong> de {total}
                {resultado.truncado ? '+' : ''}
              </span>
              <button type="button" onClick={() => setIndice((i) => Math.min(total - 1, i + 1))} disabled={indice >= total - 1} aria-label="Siguiente">
                ▶
              </button>
            </div>
            <TextoMetricas m={actual.metricas} />
            <div className="acciones">
              <button
                type="button"
                disabled={esFavorita}
                onClick={() =>
                  set({ favoritas: [...horarios.favoritas, { id: nuevoId(), nombre: `Opción ${horarios.favoritas.length + 1}`, comisiones: actual.comisiones.map((c) => c.id) }] })
                }
              >
                {esFavorita ? '★ En favoritas' : '☆ Guardar en favoritas'}
              </button>
              <button type="button" onClick={() => setOpciones({ descartadas: [...horarios.opciones.descartadas, actual.clave] })}>
                Descartar
              </button>
            </div>
          </div>
        )}

        {mostradas.length > 0 && (
          <>
            {favorita && <TextoMetricas m={calcularMetricas(comisionesFav)} />}
            {favorita && comisionesFav.length < favorita.comisiones.length && <p className="warn">Algunas comisiones de esta favorita se borraron.</p>}
            <ul className="leyenda-comb">
              {mostradas.map((c) => (
                <li key={c.id}>
                  <span className={`punto m${colorDe(c.materiaId)}`} />
                  <span>
                    <strong>{info(c.materiaId).nombre}</strong> · {c.codigo} · {c.sede} · {c.turno}
                    {c.docente ? ` · ${c.docente}` : ''}
                  </span>
                  {!favorita && (
                    <button
                      type="button"
                      className={`icono ${horarios.opciones.fijadas[c.materiaId] === c.id ? 'activo' : ''}`}
                      onClick={() => toggleFijar(c)}
                      title="Fijar esta comisión"
                      aria-pressed={horarios.opciones.fijadas[c.materiaId] === c.id}
                    >
                      📌
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <GrillaSemanal comisiones={mostradas} colorDe={colorDe} bloqueos={horarios.bloqueos} />
          </>
        )}

        {horarios.favoritas.length > 0 && (
          <div className="favoritas">
            <h3>Favoritas</h3>
            <ul>
              {horarios.favoritas.map((f) => {
                const coms = f.comisiones.map((id) => horarios.comisiones.find((c) => c.id === id)).filter((c): c is Comision => !!c);
                return (
                  <li key={f.id} className={favVista === f.id ? 'activa' : ''}>
                    <input
                      className="nombre-fav"
                      value={f.nombre}
                      aria-label="Nombre de la favorita"
                      onChange={(e) => set({ favoritas: horarios.favoritas.map((x) => (x.id === f.id ? { ...x, nombre: e.target.value } : x)) })}
                    />
                    <span className="muted chico">{coms.map((c) => c.codigo).join(' · ')}</span>
                    <TextoMetricas m={calcularMetricas(coms)} />
                    <div className="acciones-fila">
                      <button type="button" onClick={() => setFavVista(favVista === f.id ? null : f.id)}>
                        {favVista === f.id ? 'Ocultar' : 'Ver'}
                      </button>
                      <button
                        type="button"
                        className="icono"
                        aria-label={`Quitar ${f.nombre}`}
                        onClick={() => {
                          if (favVista === f.id) setFavVista(null);
                          set({ favoritas: horarios.favoritas.filter((x) => x.id !== f.id) });
                        }}
                      >
                        🗑
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}

function ChipMateria({ id, activa, color, n, onClick }: { id: string; activa: boolean; color: number; n: number; onClick: () => void }) {
  // Sedes donde se dicta (horarios 2026, o 2023 si no figura), para elegir sabiendo si es Medrano o Campus.
  const sedes = resumenSedes(referencia(id).filas)
    .map((s) => s.sede)
    .join(' · ');
  return (
    <button type="button" className={`chip-materia ${activa ? `activa m${color}` : ''}`} aria-pressed={activa} onClick={onClick}>
      {info(id).nombre}
      {activa && <span className="cuenta">{n === 0 ? 'sin comisiones' : `${n} com.`}</span>}
      {!activa && sedes && <span className="cuenta">{sedes}</span>}
    </button>
  );
}

function EstadoResultado({ elegidas, resultado }: { elegidas: string[]; resultado: ReturnType<typeof generarCombinaciones> }) {
  if (elegidas.length === 0) return <p className="muted">Elegí materias y cargá sus comisiones para ver combinaciones.</p>;
  if (resultado.sinComisiones.length)
    return <p className="muted">Falta cargar comisiones de: {resultado.sinComisiones.map((id) => info(id).nombre).join(', ')}.</p>;
  if (resultado.sinOpciones.length)
    return (
      <p className="warn">
        Con las franjas bloqueadas, los turnos y sedes elegidos, sin sábados o la comisión fijada, no queda ninguna comisión posible de:{' '}
        {resultado.sinOpciones.map((id) => info(id).nombre).join(', ')}.
      </p>
    );
  if (resultado.combinaciones.length === 0)
    return <p className="warn">No hay combinaciones válidas con estas opciones. Probá permitir superposición, sacar el día libre, permitir cambiar de sede en el día o liberar franjas.</p>;
  return (
    <p className="muted">
      {resultado.truncado
        ? `Hay demasiadas combinaciones: se muestran las primeras ${resultado.combinaciones.length}, ordenadas. Fijá alguna comisión para acotar.`
        : resultado.combinaciones.length === 1
          ? '1 combinación posible.'
          : `${resultado.combinaciones.length} combinaciones posibles, de la mejor a la peor.`}
    </p>
  );
}
