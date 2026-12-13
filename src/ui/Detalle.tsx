import { plan } from '../domain/plan';
import { correlativasDe, estadoDe, type EstadoMateria, type TipoEstado } from '../domain/estado';
import {
  bloqueosTransitivos,
  desbloquea,
  nuevasHabilitadas,
  puedeCursar,
  puedeRendir,
  type Faltante,
} from '../domain/correlatividades';
import type { Requisitos } from '../domain/types';
import { useApp } from './AppContext';
import { DURACION, ETIQUETA_ESTADO, ROMANO, electiva, espacio, hoy, info, materia } from './catalogo';

function Chip({ id, extra }: { id: string; extra?: string }) {
  const { seleccionar, nivel } = useApp();
  return (
    <button type="button" className={`chip n${nivel(id)}`} onClick={() => seleccionar(id)} title={info(id).nombre}>
      {info(id).nombreCorto}
      {extra && <small> {extra}</small>}
    </button>
  );
}

function ListaReq({ r, faltan, rendir }: { r: Requisitos; faltan: Faltante[]; rendir?: boolean }) {
  const falta = new Map(faltan.map((f) => [f.id, f]));
  const items = [
    ...r.cursadas.map((id) => ({ id, req: rendir && !r.literal ? 'aprobada' : 'cursada' })),
    ...r.aprobadas.map((id) => ({ id, req: 'aprobada' })),
  ];
  if (r.todasLasPrevias) {
    const n = faltan.length;
    return (
      <p>
        Todas las asignaturas previas aprobadas (sin contar PPS).{' '}
        {n === 0 ? <span className="ok-txt">✓ cumplido</span> : <span className="falta-txt">Faltan {n}.</span>}
      </p>
    );
  }
  if (items.length === 0) return <p className="muted">Sin correlativas.</p>;
  return (
    <ul className="reqs">
      {items.map(({ id, req }) => (
        <li key={id + req} className={falta.has(id) ? 'falta' : 'ok'}>
          <span aria-hidden>{falta.has(id) ? '✗' : '✓'}</span> <Chip id={id} /> <small className="muted">{req}</small>
        </li>
      ))}
    </ul>
  );
}

function EditorEstado({ id }: { id: string }) {
  const { estado, setMateria } = useApp();
  const e = estadoDe(estado, id);
  const set = (x: EstadoMateria) => setMateria(id, x);
  const nota = e.estado === 'aprobada' || e.estado === 'aprobacionDirecta' ? e.nota : null;
  const fecha = e.estado === 'aprobada' || e.estado === 'aprobacionDirecta' ? e.fecha : hoy();

  const cambiarTipo = (t: TipoEstado) => {
    if (t === e.estado) return;
    if (t === 'pendiente') set({ estado: 'pendiente' });
    else if (t === 'cursando') set({ estado: 'cursando' });
    else if (t === 'regular') set({ estado: 'regular', fechaFirma: hoy() });
    else set({ estado: t, nota, fecha });
  };

  return (
    <div className="editor">
      <div className="segmentado" role="radiogroup" aria-label="Estado">
        {(Object.keys(ETIQUETA_ESTADO) as TipoEstado[]).map((t) => (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={e.estado === t}
            className={`e-${t} ${e.estado === t ? 'activo' : ''}`}
            onClick={() => cambiarTipo(t)}
          >
            {ETIQUETA_ESTADO[t]}
          </button>
        ))}
      </div>
      {e.estado === 'cursando' && (
        <label>
          Período
          <input
            placeholder="ej. 2027 1C"
            value={e.periodo ?? ''}
            onChange={(ev) => set({ estado: 'cursando', periodo: ev.target.value || undefined })}
          />
        </label>
      )}
      {e.estado === 'regular' && (
        <label>
          Fecha de firma
          <input type="date" value={e.fechaFirma ?? ''} onChange={(ev) => set({ estado: 'regular', fechaFirma: ev.target.value || undefined })} />
        </label>
      )}
      {(e.estado === 'aprobada' || e.estado === 'aprobacionDirecta') && (
        <div className="fila">
          <label>
            Nota
            <input
              type="number"
              min={1}
              max={10}
              step={1}
              inputMode="numeric"
              value={e.nota ?? ''}
              onChange={(ev) => {
                const v = ev.target.value === '' ? null : Number(ev.target.value);
                set({ ...e, nota: v != null && v >= 1 && v <= 10 ? v : null });
              }}
            />
          </label>
          <label>
            Fecha
            <input type="date" value={e.fecha} onChange={(ev) => set({ ...e, fecha: ev.target.value })} />
          </label>
        </div>
      )}
    </div>
  );
}

export function Detalle() {
  const app = useApp();
  const { seleccion: id, seleccionar, estado, asignacion, asignarElectiva, setCuatrimestre, setModalidad } = app;
  if (!id) return null;

  const i = info(id);
  const m = materia(id);
  const esp = espacio(id);
  const el = electiva(id);
  const idEstado = esp ? asignacion[id] : id;
  const c = correlativasDe(plan, id);
  const cursar = puedeCursar(plan, estado, id);
  const rendir = puedeRendir(plan, estado, id);
  const bloqueos = cursar.ok || cursar.motivo ? [] : bloqueosTransitivos(plan, estado, id);
  const deps = desbloquea(plan, id);
  const nuevas = app.nivel(id) < 3 && !esp ? nuevasHabilitadas(plan, estado, id) : [];
  const mods = m?.modalidades ?? el?.modalidades ?? [{ duracion: 'C' as const, horasSemanales: 6, horasTotales: 96 }];
  const modElegida = (m && estado.modalidades?.[id]) ?? mods[0].duracion;
  const esCuatrimestral = !!(m || esp) && modElegida !== 'anual';

  return (
    <aside className="detalle" aria-label={`Detalle de ${i.nombre}`}>
      <header>
        <div>
          <h2>{i.nombre}</h2>
          <p className="muted">
            {m && (
              <>
                {m.numero != null && `N° ${m.numero} · `}
                {m.anioFRBA}° año · nivel {m.nivelOrdenanza ? ROMANO[m.nivelOrdenanza] : '—'}
                {m.tipo === 'integradora' && ' · integradora'}
              </>
            )}
            {esp && `${esp.anioFRBA}° año · ${plan.categoriasElectivas[esp.categoria].nombre}`}
            {el && plan.categoriasElectivas[el.categoria].nombre}
          </p>
        </div>
        <button type="button" className="cerrar" onClick={() => seleccionar(null)} aria-label="Cerrar">
          ✕
        </button>
      </header>

      <p className="muted">
        {mods.map((x) => `${DURACION[x.duracion]}${x.horasSemanales != null ? ` · ${x.horasSemanales} h/sem` : ''}`).join(' o ')}
        {m?.horasRelojTotales && ` · ${m.horasRelojTotales} h reloj`}
        {(m ?? el) && (
          <>
            {' · '}
            <a href={(m ?? el)!.programaUrl} target="_blank" rel="noreferrer">
              programa
            </a>
          </>
        )}
      </p>

      {esp && (
        <label>
          Electiva elegida
          <select value={estado.electivasAsignadas[id] ?? ''} onChange={(ev) => asignarElectiva(id, ev.target.value || null)}>
            <option value="">{asignacion[id] ? `Automática (${info(asignacion[id]!).nombre})` : 'Sin elegir'}</option>
            {plan.electivas
              .filter((e) => e.categoria === esp.categoria)
              .map((e) => {
                const otro = Object.entries(asignacion).find(([s, v]) => v === e.id && s !== id)?.[0];
                return (
                  <option key={e.id} value={e.id}>
                    {e.nombre}
                    {otro ? ` (ocupa ${info(otro).nombreCorto})` : ''}
                  </option>
                );
              })}
          </select>
        </label>
      )}

      {idEstado ? (
        <EditorEstado id={idEstado} />
      ) : (
        <p className="muted">Elegí una electiva para cargar su estado.</p>
      )}

      {(m?.modalidades.length ?? 0) > 1 && (
        <label>
          Modalidad
          <select value={estado.modalidades?.[id] ?? ''} onChange={(ev) => setModalidad(id, (ev.target.value || null) as 'C' | 'anual' | null)}>
            <option value="">Por defecto ({DURACION[mods[0].duracion]})</option>
            {mods.map((x) => (
              <option key={x.duracion} value={x.duracion}>
                {DURACION[x.duracion]} · {x.horasSemanales} h/sem
              </option>
            ))}
          </select>
        </label>
      )}
      {esCuatrimestral && (
        <label>
          Ubicación en el plan
          <select value={estado.cuatrimestres?.[id] ?? ''} onChange={(ev) => setCuatrimestre(id, (ev.target.value || null) as '1C' | '2C' | null)}>
            <option value="">Automática</option>
            <option value="1C">1° cuatrimestre</option>
            <option value="2C">2° cuatrimestre</option>
          </select>
        </label>
      )}

      {m?.aConfirmar?.map((t) => (
        <p key={t} className="warn">
          A confirmar: {t}
        </p>
      ))}
      {m?.condicionesEspeciales.map((t) => (
        <p key={t} className="nota">
          {t}
        </p>
      ))}

      <h3>
        Para cursar{' '}
        {cursar.ok ? <span className="pill ok">habilitada</span> : cursar.motivo ? null : <span className="pill falta">bloqueada</span>}
      </h3>
      <ListaReq r={c.cursar} faltan={cursar.faltan} />

      <h3>
        Para rendir {rendir.ok && <span className="pill ok">podés rendir</span>}
        {rendir.motivo === 'noRegular' && <span className="pill">primero regularizala</span>}
      </h3>
      <ListaReq r={c.rendir} faltan={rendir.faltan} rendir />

      {bloqueos.length > 0 && (
        <>
          <h3>Qué la bloquea (toda la cadena)</h3>
          <div className="chips">
            {bloqueos.map((f) => (
              <Chip key={f.id} id={f.id} extra={f.requerido === 'aprobada' ? '(aprobar)' : '(cursar)'} />
            ))}
          </div>
        </>
      )}

      {deps.length > 0 && (
        <>
          <h3>Es correlativa de</h3>
          <div className="chips">
            {deps.map((d) => (
              <Chip key={d.id} id={d.id} extra={d.para === 'rendir' ? '(para rendir)' : d.requerido === 'aprobada' ? '(aprobada)' : ''} />
            ))}
          </div>
        </>
      )}
      {nuevas.length > 0 && (
        <>
          <h3>Si la aprobás, se te habilita para cursar</h3>
          <div className="chips">
            {nuevas.map((x) => (
              <Chip key={x} id={x} />
            ))}
          </div>
        </>
      )}
    </aside>
  );
}
