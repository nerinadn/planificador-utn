import { useMemo, useState, type DragEvent } from 'react';
import { useApp } from './AppContext';
import { plan } from '../domain/plan';
import { nuevoId } from '../domain/horarios';
import {
  cargaPorCuatri,
  etiquetaCorta,
  etiquetaOrden,
  finCursada,
  inicioCursada,
  inicioSugerido,
  modalidadesDe,
  momentoDeOrden,
  ordenCuatri,
  ordenDesde,
  ordenInicio,
  ordenTurno,
  pendientes,
  primerCuatriPosible,
  primerTurnoPosible,
  problemasNuevos,
  promocionable,
  modalidadAlUbicar,
  ubicacionCursada,
  ubicacionFinal,
  type Ubicacion,
  resumir,
  sinFinal,
  sugerirPlan,
  turnoDeOrden,
  validarEscenario,
  horasDe,
  type Cursada,
  type Escenario,
  type FinalPlan,
  type ModalidadCursada,
  type Problema,
} from '../domain/planificador';
import { info } from './catalogo';

type Tipo = 'cursada' | 'final';
interface Ref {
  tipo: Tipo;
  id: string;
}

const anioDe = (id: string) => plan.materias.find((m) => m.id === id)?.anioFRBA ?? plan.espaciosElectivos.find((s) => s.id === id)?.anioFRBA ?? 5;

function nombreItem(id: string, asignacion: Record<string, string | null>) {
  const i = info(id);
  const el = i.tipo === 'espacio' ? asignacion[id] : null;
  return { corto: el ? info(el).nombre : i.nombreCorto, sub: el ? i.nombreCorto : null, largo: i.nombre };
}

const textoFaltan = (p: Pick<Problema, 'faltan'>) =>
  p.faltan?.length ? ` Falta: ${p.faltan.map((f) => `${info(f.id).nombreCorto} (${f.requerido})`).join(', ')}.` : '';
const textoUbicacion = (u: Ubicacion) => (u.motivo ?? 'No cumple las correlativas.') + textoFaltan(u);
const esTurno = (o: number) => o % 5 === 0 || o % 5 === 2 || o % 5 === 4;

export function PlanificadorView() {
  const { estado, planificador, setPlanificador, asignacion, seleccionar } = useApp();
  const { escenarios } = planificador;
  const esc = escenarios.find((e) => e.id === planificador.activo) ?? escenarios[0] ?? null;

  const [editando, setEditando] = useState<Ref | null>(null);
  const [colocando, setColocando] = useState<Ref | null>(null);
  const [arrastrando, setArrastrando] = useState<Ref | null>(null);
  const [aviso, setAviso] = useState<{ cambio: string; nuevos: Problema[] } | null>(null);
  const [panel, setPanel] = useState<'sugerir' | 'comparar' | null>(null);
  const [verProblemas, setVerProblemas] = useState(false);

  const problemas = useMemo(() => (esc ? validarEscenario(plan, estado, esc) : []), [esc, estado]);
  const porItem = useMemo(() => {
    const m = new Map<string, Problema[]>();
    for (const p of problemas) m.set(`${p.tipo}:${p.id}`, [...(m.get(`${p.tipo}:${p.id}`) ?? []), p]);
    return m;
  }, [problemas]);
  const resumen = useMemo(() => (esc ? resumir(plan, estado, esc) : null), [esc, estado]);
  const carga = useMemo(() => (esc ? cargaPorCuatri(plan, esc) : new Map()), [esc]);
  const pend = useMemo(() => (esc ? pendientes(plan, estado, esc) : { cursar: [], rendir: [] }), [esc, estado]);
  /** Desde cuándo se puede ubicar cada pendiente, con el escenario como está. */
  const desdeCuando = useMemo(() => {
    const m = new Map<string, number | null>();
    if (!esc) return m;
    for (const id of pend.cursar) m.set(`cursada:${id}`, primerCuatriPosible(plan, estado, esc, id));
    for (const id of pend.rendir) m.set(`final:${id}`, primerTurnoPosible(plan, estado, esc, id));
    return m;
  }, [esc, estado, pend]);
  const activo = arrastrando ?? colocando;

  const guardarEscenarios = (f: (es: Escenario[]) => Escenario[], activo?: string | null) =>
    setPlanificador((p) => ({ escenarios: f(p.escenarios), activo: activo === undefined ? p.activo : activo }));

  /**
   * Aplica un cambio al escenario activo. Si rompe algo (otra materia deja de cumplir sus
   * correlativas), pide confirmación y, si se hace igual, deja el aviso de qué se rompió.
   */
  const cambiar = (descripcion: string, f: (e: Escenario) => Escenario) => {
    if (!esc) return;
    const nuevo = f(esc);
    const nuevos = problemasNuevos(validarEscenario(plan, estado, esc), validarEscenario(plan, estado, nuevo));
    if (nuevos.length) {
      const lista = nuevos.map((p) => `• ${p.tipo === 'final' ? 'Final de ' : ''}${info(p.id).nombreCorto}: ${p.mensaje}${textoFaltan(p)}`).join('\n');
      if (!confirm(`Al ${descripcion} se rompe:\n${lista}\n\n¿Hacerlo igual?`)) return;
    }
    setAviso(nuevos.length ? { cambio: descripcion, nuevos } : null);
    guardarEscenarios((es) => es.map((e) => (e.id === esc.id ? nuevo : e)));
  };
  const [rechazo, setRechazo] = useState<string | null>(null);

  const crear = (base: Partial<Escenario> & Pick<Escenario, 'nombre'>) => {
    const nuevo: Escenario = { id: nuevoId(), inicio: esc?.inicio ?? inicioSugerido(new Date()), cursadas: [], finales: [], ...base };
    guardarEscenarios((es) => [...es, nuevo], nuevo.id);
    setAviso(null);
  };

  // ---------- colocar / mover ----------

  const colocarCursada = (id: string, o: number) => {
    if (!esc) return;
    const { anio, c } = momentoDeOrden(o);
    const previa = esc.cursadas.find((x) => x.id === id);
    // Una "cuatrimestral o anual" que se suelta en 2C pasa a cuatrimestral.
    const modalidad: ModalidadCursada = modalidadAlUbicar(plan, esc, id, c);
    const nueva: Cursada = { id, anio, c, modalidad, ...(previa?.promocion ? { promocion: true } : {}) };
    cambiar(`${previa ? 'mover' : 'agregar'} ${info(id).nombreCorto} a ${etiquetaCorta(o)}`, (e) => ({
      ...e,
      cursadas: [...e.cursadas.filter((x) => x.id !== id), nueva],
    }));
  };

  const colocarFinal = (id: string, o: number) => {
    const t = turnoDeOrden(o);
    const previo = esc?.finales.some((x) => x.id === id);
    cambiar(`${previo ? 'mover' : 'agregar'} el final de ${info(id).nombreCorto} a ${etiquetaCorta(o)}`, (e) => ({
      ...e,
      finales: [...e.finales.filter((x) => x.id !== id), { id, anio: t.anio, turno: t.turno }],
    }));
  };

  /** Dónde se puede ubicar un item (una cursada soltada en un turno = planificar su final). */
  const ubicacion = (ref: Ref, o: number): Ubicacion => {
    if (!esc) return { ok: false, faltan: [] };
    if (esTurno(o)) return ubicacionFinal(plan, estado, esc, ref.id, o);
    if (ref.tipo === 'final') return { ok: false, motivo: 'Los finales van en un turno de examen.', faltan: [] };
    return ubicacionCursada(plan, estado, esc, ref.id, o);
  };

  const soltar = (ref: Ref, o: number) => {
    setColocando(null);
    setArrastrando(null);
    const u = ubicacion(ref, o);
    if (!u.ok) {
      setRechazo(`No se puede ubicar ${esTurno(o) ? 'el final de ' : ''}${info(ref.id).nombreCorto} en ${etiquetaCorta(o)}: ${textoUbicacion(u)}`);
      return;
    }
    setRechazo(null);
    if (esTurno(o)) colocarFinal(ref.id, o);
    else colocarCursada(ref.id, o);
  };

  const quitar = (ref: Ref) => {
    cambiar(`quitar ${ref.tipo === 'final' ? 'el final de ' : ''}${info(ref.id).nombreCorto}`, (e) =>
      ref.tipo === 'cursada' ? { ...e, cursadas: e.cursadas.filter((x) => x.id !== ref.id) } : { ...e, finales: e.finales.filter((x) => x.id !== ref.id) },
    );
    setEditando(null);
  };

  const arrastrar = (ref: Ref) => (ev: DragEvent) => {
    ev.dataTransfer.setData('text/plain', JSON.stringify(ref));
    ev.dataTransfer.effectAllowed = 'move';
    setArrastrando(ref);
  };
  const finArrastre = () => setArrastrando(null);
  const recibir = (o: number) => ({
    onDragOver: (ev: DragEvent) => {
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'move';
    },
    onDrop: (ev: DragEvent) => {
      ev.preventDefault();
      try {
        soltar(JSON.parse(ev.dataTransfer.getData('text/plain')) as Ref, o);
      } catch {
        /* no es un item del planificador */
      }
    },
  });

  // ---------- sin escenarios ----------

  if (!esc) {
    return (
      <div className="planificador">
        <section className="paso">
          <h2>Planificador</h2>
          <p className="muted">
            Armá escenarios (Plan A, Plan B…) con los cuatrimestres que te faltan hasta recibirte. Cada escenario valida las correlativas contra lo que
            planificaste antes: lo cursado cuenta como regularizado y los finales como aprobados.
          </p>
          <div className="acciones">
            <button type="button" className="primario" onClick={() => setPanel('sugerir')}>
              Sugerir un plan
            </button>
            <button type="button" onClick={() => crear({ nombre: 'Plan A' })}>
              Empezar vacío
            </button>
          </div>
        </section>
        {panel === 'sugerir' && (
          <PanelSugerir
            inicio={inicioSugerido(new Date())}
            onCrear={(s) => {
              crear({ nombre: 'Plan A', ...s });
              setPanel(null);
            }}
          />
        )}
      </div>
    );
  }

  // ---------- línea de tiempo ----------

  const desde = ordenDesde(esc);
  const ultimos = [
    ...esc.cursadas.map(finCursada),
    ...esc.finales.map((f) => ordenTurno(f.anio, f.turno)),
    ordenInicio(esc),
  ];
  const anioFin = Math.max(...ultimos.map((o) => Math.floor(o / 5))) + 1;
  const anios = Array.from({ length: anioFin - Math.floor(desde / 5) + 1 }, (_, i) => Math.floor(desde / 5) + i);
  const egresoTxt = resumen!.egreso.completo
    ? resumen!.egreso.orden != null
      ? etiquetaOrden(resumen!.egreso.orden)
      : 'ya completaste todo'
    : `incompleto: faltan ${resumen!.egreso.faltan.length}`;

  const editItem = editando
    ? editando.tipo === 'cursada'
      ? esc.cursadas.find((c) => c.id === editando.id)
      : esc.finales.find((f) => f.id === editando.id)
    : null;

  return (
    <div className="planificador">
      <div className="escenarios">
        <div className="tabs-esc" role="tablist" aria-label="Escenarios">
          {escenarios.map((e) => (
            <button
              key={e.id}
              type="button"
              role="tab"
              aria-selected={e.id === esc.id}
              className={e.id === esc.id ? 'activa' : ''}
              onClick={() => {
                guardarEscenarios((x) => x, e.id);
                setEditando(null);
                setAviso(null);
              }}
            >
              {e.nombre}
            </button>
          ))}
        </div>
        <div className="acciones">
          <button type="button" onClick={() => crear({ nombre: `Plan ${String.fromCharCode(65 + escenarios.length)}` })}>
            + Nuevo
          </button>
          <button type="button" onClick={() => crear({ ...esc, id: nuevoId(), nombre: `${esc.nombre} (copia)` })}>
            Duplicar
          </button>
          <button type="button" className={panel === 'sugerir' ? 'activo' : ''} onClick={() => setPanel(panel === 'sugerir' ? null : 'sugerir')}>
            Sugerir plan
          </button>
          <button type="button" className={panel === 'comparar' ? 'activo' : ''} onClick={() => setPanel(panel === 'comparar' ? null : 'comparar')} disabled={escenarios.length < 2}>
            Comparar
          </button>
          <button
            type="button"
            className="peligro"
            onClick={() => {
              if (!confirm(`¿Borrar el escenario «${esc.nombre}»?`)) return;
              const resto = escenarios.filter((e) => e.id !== esc.id);
              guardarEscenarios(() => resto, resto[0]?.id ?? null);
            }}
          >
            Borrar
          </button>
        </div>
      </div>

      {panel === 'sugerir' && (
        <PanelSugerir
          inicio={esc.inicio}
          onCrear={(s) => {
            crear({ nombre: 'Sugerido', ...s });
            setPanel(null);
          }}
          onReemplazar={(s) => {
            if (!confirm(`¿Reemplazar todo lo planificado en «${esc.nombre}»?`)) return;
            cambiar('reemplazar con el plan sugerido', (e) => ({ ...e, ...s }));
            setPanel(null);
          }}
        />
      )}
      {panel === 'comparar' && <Comparar />}

      <section className="paso resumen-esc">
        <div className="fila-resumen">
          <label className="nombre-esc">
            <span className="muted chico">Nombre</span>
            <input value={esc.nombre} onChange={(e) => guardarEscenarios((es) => es.map((x) => (x.id === esc.id ? { ...x, nombre: e.target.value } : x)))} />
          </label>
          <label>
            <span className="muted chico">Empieza en</span>
            <span className="inicio">
              <select
                value={esc.inicio.c}
                onChange={(e) => cambiar('cambiar el inicio', (x) => ({ ...x, inicio: { ...x.inicio, c: Number(e.target.value) as 1 | 2 } }))}
                aria-label="Cuatrimestre de inicio"
              >
                <option value={1}>1C</option>
                <option value={2}>2C</option>
              </select>
              <input
                type="number"
                min={2020}
                max={2100}
                value={esc.inicio.anio}
                onChange={(e) => {
                  const anio = Number(e.target.value);
                  if (Number.isInteger(anio) && anio >= 2020 && anio <= 2100) cambiar('cambiar el inicio', (x) => ({ ...x, inicio: { ...x.inicio, anio } }));
                }}
                aria-label="Año de inicio"
              />
            </span>
          </label>
          <div className="dato">
            <span className="muted chico">Egreso estimado</span>
            <strong className={resumen!.egreso.completo ? '' : 'warn'}>{egresoTxt}</strong>
          </div>
          <div className="dato">
            <span className="muted chico">Cuatrimestres</span>
            <strong>{resumen!.cuatrimestres}</strong>
          </div>
          <div className="dato">
            <span className="muted chico">Carga máx. / prom.</span>
            <strong>
              {resumen!.cargaMaxima} / {resumen!.cargaPromedio.toFixed(1)} h
            </strong>
          </div>
          <button type="button" className={`dato boton-dato ${problemas.length ? 'con-problemas' : ''}`} onClick={() => setVerProblemas(!verProblemas)} disabled={!problemas.length}>
            <span className="muted chico">Problemas</span>
            <strong>{problemas.length || 'ninguno'}</strong>
          </button>
        </div>
        {!resumen!.egreso.completo && (
          <p className="muted chico">
            Sin aprobar con este escenario: {resumen!.egreso.faltan.map((id) => info(id).nombreCorto).join(', ')}.
          </p>
        )}
        {verProblemas && problemas.length > 0 && (
          <ul className="lista-problemas">
            {problemas.map((p) => (
              <li key={p.clave}>
                <button type="button" className="link" onClick={() => setEditando({ tipo: p.tipo, id: p.id })}>
                  {p.tipo === 'final' ? 'Final de ' : ''}
                  {info(p.id).nombreCorto}
                </button>
                : {p.mensaje}
                {textoFaltan(p)}
              </li>
            ))}
          </ul>
        )}
      </section>

      {aviso && (
        <div className="aviso" role="alert">
          <strong>Al {aviso.cambio} se rompe:</strong>
          <ul>
            {aviso.nuevos.map((p) => (
              <li key={p.clave}>
                {p.tipo === 'final' ? 'Final de ' : ''}
                {info(p.id).nombreCorto}: {p.mensaje}
                {textoFaltan(p)}
              </li>
            ))}
          </ul>
          <button type="button" className="link" onClick={() => setAviso(null)}>
            Entendido
          </button>
        </div>
      )}

      {rechazo && (
        <div className="aviso" role="alert">
          <strong>{rechazo}</strong>{' '}
          <button type="button" className="link" onClick={() => setRechazo(null)}>
            Entendido
          </button>
        </div>
      )}

      {colocando && (
        <div className="colocando" role="status">
          Tocá {colocando.tipo === 'final' ? 'un turno de examen' : 'un cuatrimestre'} en verde para ubicar{' '}
          <strong>
            {colocando.tipo === 'final' ? 'el final de ' : ''}
            {info(colocando.id).nombreCorto}
          </strong>
          .{' '}
          <button type="button" className="link" onClick={() => setColocando(null)}>
            Cancelar
          </button>
        </div>
      )}

      {editando && editItem && (
        <EditorItem
          refItem={editando}
          item={editItem}
          esc={esc}
          problemas={porItem.get(`${editando.tipo}:${editando.id}`) ?? []}
          onCerrar={() => setEditando(null)}
          onQuitar={() => quitar(editando)}
          onVerDetalle={() => seleccionar(editando.id)}
          onCursada={(cambio, desc) =>
            cambiar(desc, (e) => ({
              ...e,
              cursadas: e.cursadas.map((c) => (c.id === editando.id ? { ...c, ...cambio } : c)),
              // Con promoción no lleva final.
              finales: cambio.promocion ? e.finales.filter((f) => f.id !== editando.id) : e.finales,
            }))
          }
          ubicacion={(o) => ubicacion(editando, o)}
          onMover={(o) => soltar(editando, o)}
          onAgregarFinal={(o) => colocarFinal(editando.id, o)}
        />
      )}

      <div className={`linea-tiempo ${colocando ? 'colocando-activo' : ''}`}>
        {anios.map((anio) => (
          <section key={anio} className="anio-plan">
            <h3>{anio}</h3>
            <div className="slots">
              {[0, 1, 2, 3, 4].map((k) => {
                const o = anio * 5 + k;
                if (o < desde) return <div key={k} className="slot vacio-antes" aria-hidden />;
                const esCuat = k === 1 || k === 3;
                const cc = carga.get(o);
                const empiezan = esc.cursadas.filter((c) => inicioCursada(c) === o).sort((a, b) => anioDe(a.id) - anioDe(b.id));
                const siguen = esc.cursadas.filter((c) => inicioCursada(c) < o && finCursada(c) >= o);
                const finales = esc.finales.filter((f) => ordenTurno(f.anio, f.turno) === o);
                const antesInicio = esCuat && o < ordenInicio(esc);
                const ub = activo ? ubicacion(activo, o) : null;
                return (
                  <div
                    key={k}
                    className={`slot ${esCuat ? 'cuatri' : 'turno'} ${antesInicio ? 'deshabilitado' : ''} ${ub ? (ub.ok ? 'posible' : 'no-posible') : ''}`}
                    title={ub && !ub.ok ? textoUbicacion(ub) : undefined}
                    {...(antesInicio ? {} : recibir(o))}
                    onClick={() => colocando && !antesInicio && soltar(colocando, o)}
                  >
                    <div className="slot-cab">
                      <span>{esCuat ? (k === 1 ? '1° cuatrimestre' : '2° cuatrimestre') : `Turno ${['febrero', '', 'julio', '', 'diciembre'][k]}`}</span>
                      {esCuat && cc && (
                        <span className="muted chico">
                          {cc.cursadas.filter((c: Cursada) => horasDe(plan, c) > 0).length} mat. · {cc.horas} h
                        </span>
                      )}
                    </div>
                    {antesInicio && <span className="muted chico">antes del inicio</span>}
                    {empiezan.map((c) => (
                      <Chip
                        key={c.id}
                        refItem={{ tipo: 'cursada', id: c.id }}
                        nombre={nombreItem(c.id, asignacion)}
                        detalle={
                          sinFinal(plan, c.id)
                            ? 'sin carga horaria · sin final'
                            : `${horasDe(plan, c)} h${c.modalidad === 'anual' ? ' · anual' : ''}${
                                c.promocion ? ' · promoción, sin final' : promocionable(plan, c.id) ? ' · promocionable' : ''
                              }`
                        }
                        problemas={porItem.get(`cursada:${c.id}`)}
                        activo={editando?.tipo === 'cursada' && editando.id === c.id}
                        onClick={() => setEditando({ tipo: 'cursada', id: c.id })}
                        onDragStart={arrastrar({ tipo: 'cursada', id: c.id })}
                        onDragEnd={finArrastre}
                        anio={anioDe(c.id)}
                      />
                    ))}
                    {siguen.map((c) => (
                      <div key={c.id} className={`chip-plan sigue a${anioDe(c.id)}`} title="Anual: sigue desde el 1° cuatrimestre">
                        ↳ {nombreItem(c.id, asignacion).corto}
                      </div>
                    ))}
                    {finales.map((f) => (
                      <Chip
                        key={f.id}
                        refItem={{ tipo: 'final', id: f.id }}
                        nombre={nombreItem(f.id, asignacion)}
                        detalle="final"
                        problemas={porItem.get(`final:${f.id}`)}
                        activo={editando?.tipo === 'final' && editando.id === f.id}
                        onClick={() => setEditando({ tipo: 'final', id: f.id })}
                        onDragStart={arrastrar({ tipo: 'final', id: f.id })}
                        onDragEnd={finArrastre}
                        anio={anioDe(f.id)}
                        final
                      />
                    ))}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      <section className="paso bandeja">
        <h3>Sin planificar ({pend.cursar.length})</h3>
        <p className="muted chico">
          Arrastrá a un cuatrimestre, o tocá una y después el cuatrimestre. Se marcan en verde los cuatrimestres donde ya cumple las correlativas con lo
          que planificaste antes; las bloqueadas se habilitan cuando planificás sus correlativas.
        </p>
        <Bandeja
          ids={pend.cursar}
          tipo="cursada"
          desde={desdeCuando}
          asignacion={asignacion}
          elegido={colocando}
          onElegir={(r) => setColocando(r)}
          onDragStart={(r) => arrastrar(r)}
          onDragEnd={finArrastre}
          vacio="Todo lo que falta cursar está planificado."
        />
        <h3>Finales sin planificar ({pend.rendir.length})</h3>
        <Bandeja
          ids={pend.rendir}
          tipo="final"
          desde={desdeCuando}
          asignacion={asignacion}
          elegido={colocando}
          onElegir={(r) => setColocando(r)}
          onDragStart={(r) => arrastrar(r)}
          onDragEnd={finArrastre}
          vacio="No hay finales pendientes sin turno."
        />
      </section>
    </div>
  );
}

function Bandeja({
  ids,
  tipo,
  desde,
  asignacion,
  elegido,
  onElegir,
  onDragStart,
  onDragEnd,
  vacio,
}: {
  ids: string[];
  tipo: Tipo;
  desde: Map<string, number | null>;
  asignacion: Record<string, string | null>;
  elegido: Ref | null;
  onElegir: (r: Ref | null) => void;
  onDragStart: (r: Ref) => (e: DragEvent) => void;
  onDragEnd: () => void;
  vacio: string;
}) {
  if (ids.length === 0) return <div className="chips-bandeja"><span className="muted chico">{vacio}</span></div>;
  const orden = (id: string) => desde.get(`${tipo}:${id}`) ?? Infinity;
  const habilitadas = ids.filter((id) => orden(id) !== Infinity).sort((a, b) => orden(a) - orden(b) || anioDe(a) - anioDe(b));
  const bloqueadas = ids.filter((id) => orden(id) === Infinity).sort((a, b) => anioDe(a) - anioDe(b));
  const chip = (id: string, bloqueada: boolean) => {
    const o = desde.get(`${tipo}:${id}`);
    const sel = elegido?.id === id && elegido.tipo === tipo;
    return (
      <button
        key={id}
        type="button"
        draggable={!bloqueada}
        onDragStart={bloqueada ? undefined : onDragStart({ tipo, id })}
        onDragEnd={onDragEnd}
        disabled={bloqueada}
        className={`chip-plan a${anioDe(id)} ${tipo === 'final' ? 'final' : ''} ${sel ? 'elegido' : ''} ${bloqueada ? 'bloqueada' : ''}`}
        onClick={() => onElegir(sel ? null : { tipo, id })}
        title={bloqueada ? 'Todavía no se habilita: planificá antes sus correlativas.' : info(id).nombre}
      >
        <span className="chip-nombre">{nombreItem(id, asignacion).corto}</span>
        <span className="chip-det">
          {bloqueada ? '🔒 bloqueada' : `desde ${etiquetaCorta(o!)}`}
          {tipo === 'cursada' && promocionable(plan, id) ? ' · promocionable' : ''}
        </span>
      </button>
    );
  };
  return (
    <>
      <div className="chips-bandeja">{habilitadas.map((id) => chip(id, false))}</div>
      {bloqueadas.length > 0 && (
        <details className="bloqueadas">
          <summary className="muted chico">Bloqueadas por correlativas sin planificar ({bloqueadas.length})</summary>
          <div className="chips-bandeja">{bloqueadas.map((id) => chip(id, true))}</div>
        </details>
      )}
    </>
  );
}

function Chip({
  refItem,
  nombre,
  detalle,
  problemas,
  activo,
  onClick,
  onDragStart,
  onDragEnd,
  anio,
  final,
}: {
  refItem: Ref;
  nombre: { corto: string; sub: string | null; largo: string };
  detalle: string;
  problemas?: Problema[];
  activo: boolean;
  onClick: () => void;
  onDragStart: (e: DragEvent) => void;
  onDragEnd: () => void;
  anio: number;
  final?: boolean;
}) {
  return (
    <button
      type="button"
      draggable
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`chip-plan a${anio} ${final ? 'final' : ''} ${problemas?.length ? 'error' : ''} ${activo ? 'activo' : ''}`}
      title={`${nombre.largo}${problemas?.length ? `\n⚠ ${problemas.map((p) => p.mensaje + textoFaltan(p)).join('\n⚠ ')}` : ''}`}
      data-ref={`${refItem.tipo}:${refItem.id}`}
    >
      <span className="chip-nombre">
        {problemas?.length ? '⚠ ' : ''}
        {nombre.corto}
      </span>
      {nombre.sub && <span className="chip-sub">{nombre.sub}</span>}
      <span className="chip-det">{detalle}</span>
    </button>
  );
}

function EditorItem({
  refItem,
  item,
  esc,
  problemas,
  onCerrar,
  onQuitar,
  onVerDetalle,
  onCursada,
  onMover,
  onAgregarFinal,
  ubicacion,
}: {
  refItem: Ref;
  item: Cursada | FinalPlan;
  esc: Escenario;
  problemas: Problema[];
  onCerrar: () => void;
  onQuitar: () => void;
  onVerDetalle: () => void;
  onCursada: (c: Partial<Cursada>, desc: string) => void;
  onMover: (o: number) => void;
  onAgregarFinal: (o: number) => void;
  ubicacion: (o: number) => Ubicacion;
}) {
  const id = refItem.id;
  const desde = ordenDesde(esc);
  const opciones = Array.from({ length: 60 }, (_, i) => desde + i).filter((o) =>
    refItem.tipo === 'cursada' ? (o % 5 === 1 || o % 5 === 3) && o >= ordenInicio(esc) : o % 5 === 0 || o % 5 === 2 || o % 5 === 4,
  );
  const cursada = refItem.tipo === 'cursada' ? (item as Cursada) : null;
  const actual = cursada ? ordenCuatri(cursada.anio, cursada.c) : ordenTurno(item.anio, (item as FinalPlan).turno);
  const mods = modalidadesDe(plan, id);
  const tieneFinal = esc.finales.some((f) => f.id === id);
  const turnoSiguiente = cursada ? finCursada(cursada) + 1 : null;

  return (
    <section className="paso editor-item" aria-label={`Editar ${info(id).nombre}`}>
      <div className="editor-cab">
        <h3>
          {refItem.tipo === 'final' ? 'Final de ' : ''}
          {info(id).nombre}
        </h3>
        <button type="button" className="icono" onClick={onCerrar} aria-label="Cerrar">
          ✕
        </button>
      </div>
      {problemas.map((p) => (
        <p key={p.clave} className="warn">
          ⚠ {p.mensaje}
          {textoFaltan(p)}
        </p>
      ))}
      <div className="editor-campos">
        <label>
          {refItem.tipo === 'cursada' ? 'Cuatrimestre' : 'Turno'}
          <select value={actual} onChange={(e) => onMover(Number(e.target.value))}>
            {opciones.map((o) => {
              const u = o === actual ? null : ubicacion(o);
              return (
                <option key={o} value={o} disabled={!!u && !u.ok}>
                  {etiquetaOrden(o)}
                  {u && !u.ok ? ` — ${u.faltan.length ? `falta ${u.faltan.map((f) => info(f.id).nombreCorto).join(', ')}` : u.motivo}` : ''}
                </option>
              );
            })}
          </select>
        </label>
        {cursada && mods.length > 1 && (
          <label>
            Modalidad
            <select value={cursada.modalidad} onChange={(e) => onCursada({ modalidad: e.target.value as ModalidadCursada }, `cambiar la modalidad de ${info(id).nombreCorto}`)}>
              {mods.map((m) => (
                <option key={m.duracion} value={m.duracion === 'anual' ? 'anual' : 'C'}>
                  {m.duracion === 'anual' ? 'Anual' : 'Cuatrimestral'} · {m.horasSemanales} h/sem
                </option>
              ))}
            </select>
          </label>
        )}
        {cursada && !sinFinal(plan, id) && promocionable(plan, id) && (
          <label className="check">
            <input
              type="checkbox"
              checked={!!cursada.promocion}
              onChange={(e) => onCursada({ promocion: e.target.checked || undefined }, `cambiar la promoción de ${info(id).nombreCorto}`)}
            />
            Promocionarla (aprobación directa, sin final)
          </label>
        )}
      </div>
      {cursada && !sinFinal(plan, id) && (
        <p className="muted chico">
          {promocionable(plan, id)
            ? `Se puede promocionar. ${plan.materias.find((m) => m.id === id)?.aprobacionDirecta}`
            : 'Su programa no menciona aprobación directa: se planifica con final.'}
        </p>
      )}
      <div className="acciones">
        {cursada && !cursada.promocion && !sinFinal(plan, id) && !tieneFinal && turnoSiguiente != null && ubicacion(turnoSiguiente).ok && (
          <button type="button" onClick={() => onAgregarFinal(turnoSiguiente)}>
            Planificar el final en {etiquetaCorta(turnoSiguiente)}
          </button>
        )}
        <button type="button" onClick={onVerDetalle}>
          Ver correlativas
        </button>
        <button type="button" className="peligro" onClick={onQuitar}>
          Quitar
        </button>
      </div>
    </section>
  );
}

function PanelSugerir({
  inicio,
  onCrear,
  onReemplazar,
}: {
  inicio: { anio: number; c: 1 | 2 };
  onCrear: (s: Pick<Escenario, 'inicio' | 'cursadas' | 'finales'>) => void;
  onReemplazar?: (s: Pick<Escenario, 'inicio' | 'cursadas' | 'finales'>) => void;
}) {
  const { estado } = useApp();
  const [limite, setLimite] = useState<'materias' | 'horas'>('materias');
  const [valor, setValor] = useState(5);
  const [modalidad, setModalidad] = useState<ModalidadCursada>('C');
  const [maxFinales, setMaxFinales] = useState<string>('4');
  const [promocionar, setPromocionar] = useState(true);
  const generar = () =>
    sugerirPlan(plan, estado, {
      inicio,
      maxMaterias: limite === 'materias' ? valor : null,
      maxHoras: limite === 'horas' ? valor : null,
      modalidadFlexibles: modalidad,
      maxFinalesPorTurno: maxFinales.trim() === '' ? null : Math.max(1, Number(maxFinales) || 1),
      promocionar,
    });

  return (
    <section className="paso panel-sugerir">
      <h3>Sugerir plan</h3>
      <p className="muted chico">
        Arma el camino más corto desde {etiquetaOrden(ordenCuatri(inicio.anio, inicio.c))}: en cada cuatrimestre cursa lo que habilitan las correlativas
        (primero lo que abre las cadenas más largas, como las anuales) y en cada turno rinde los finales habilitados. Después lo ajustás a mano.
      </p>
      <div className="editor-campos">
        <label>
          Límite por cuatrimestre
          <span className="inicio">
            <input type="number" min={1} max={limite === 'horas' ? 60 : 12} value={valor} onChange={(e) => setValor(Math.max(1, Number(e.target.value) || 1))} />
            <select value={limite} onChange={(e) => setLimite(e.target.value as 'materias' | 'horas')}>
              <option value="materias">materias</option>
              <option value="horas">horas semanales</option>
            </select>
          </span>
        </label>
        <label>
          Básicas (Análisis, Álgebra, Física, Probabilidad)
          <select value={modalidad} onChange={(e) => setModalidad(e.target.value as ModalidadCursada)}>
            <option value="C">Cuatrimestrales</option>
            <option value="anual">Anuales</option>
          </select>
        </label>
        <label>
          Máx. finales por turno
          <input type="number" min={1} max={10} placeholder="sin límite" value={maxFinales} onChange={(e) => setMaxFinales(e.target.value)} />
        </label>
        <label className="check">
          <input type="checkbox" checked={promocionar} onChange={(e) => setPromocionar(e.target.checked)} />
          Promocionar las que se pueden ({plan.materias.filter((m) => m.aprobacionDirecta).map((m) => m.nombreCorto).join(', ')}): sin final
        </label>
      </div>
      <div className="acciones">
        <button type="button" className="primario" onClick={() => onCrear(generar())}>
          Crear escenario sugerido
        </button>
        {onReemplazar && (
          <button type="button" onClick={() => onReemplazar(generar())}>
            Reemplazar el actual
          </button>
        )}
      </div>
    </section>
  );
}

function Comparar() {
  const { estado, planificador } = useApp();
  const filas = planificador.escenarios.map((e) => ({ e, r: resumir(plan, estado, e) }));
  return (
    <section className="paso">
      <h3>Comparar escenarios</h3>
      <div className="tabla-scroll">
        <table className="ref-tabla comparar">
          <thead>
            <tr>
              <th>Escenario</th>
              <th>Egreso</th>
              <th>Cuatrimestres</th>
              <th>Carga máx.</th>
              <th>Carga prom.</th>
              <th>Cursadas</th>
              <th>Finales</th>
              <th>Problemas</th>
            </tr>
          </thead>
          <tbody>
            {filas.map(({ e, r }) => (
              <tr key={e.id}>
                <td>{e.nombre}</td>
                <td>{r.egreso.completo ? (r.egreso.orden != null ? etiquetaCorta(r.egreso.orden) : '—') : <span className="warn">faltan {r.egreso.faltan.length}</span>}</td>
                <td>{r.cuatrimestres}</td>
                <td>{r.cargaMaxima} h</td>
                <td>{r.cargaPromedio.toFixed(1)} h</td>
                <td>{r.materias}</td>
                <td>{r.finales}</td>
                <td className={r.problemas ? 'warn' : ''}>{r.problemas}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
