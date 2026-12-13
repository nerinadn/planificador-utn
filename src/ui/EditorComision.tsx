import { useState } from 'react';
import {
  DIAS,
  NOMBRE_DIA,
  SEDES,
  TURNOS,
  aHora,
  aMinutos,
  nuevoId,
  turnoSugerido,
  validarComision,
  type Comision,
  type Dia,
  type Sede,
  type Turno,
} from '../domain/horarios';

interface FilaHorario {
  dia: Dia;
  inicio: string;
  fin: string;
}

/** Formulario para cargar o editar una comisión de una materia. */
export function EditorComision({
  materiaId,
  inicial,
  onGuardar,
  onCancelar,
}: {
  materiaId: string;
  inicial?: Comision;
  onGuardar: (c: Comision) => void;
  onCancelar: () => void;
}) {
  const [codigo, setCodigo] = useState(inicial?.codigo ?? '');
  const [sede, setSede] = useState<Sede>(inicial?.sede ?? 'Medrano');
  const [docente, setDocente] = useState(inicial?.docente ?? '');
  const [filas, setFilas] = useState<FilaHorario[]>(
    inicial?.bloques.map((b) => ({ dia: b.dia, inicio: aHora(b.inicio), fin: aHora(b.fin) })) ?? [{ dia: 'lu', inicio: '19:00', fin: '22:45' }],
  );
  // El turno se sugiere por la hora de inicio hasta que lo elijas a mano.
  const [turnoManual, setTurnoManual] = useState<Turno | null>(inicial?.turno ?? null);
  const bloques = filas.map((f) => ({ dia: f.dia, inicio: aMinutos(f.inicio), fin: aMinutos(f.fin) }));
  const turno = turnoManual ?? (Number.isFinite(bloques[0]?.inicio) ? turnoSugerido(bloques[0].inicio) : 'noche');
  const [errores, setErrores] = useState<string[]>([]);

  const cambiarFila = (i: number, cambio: Partial<FilaHorario>) => setFilas((fs) => fs.map((f, j) => (j === i ? { ...f, ...cambio } : f)));

  const guardar = () => {
    const datos = { materiaId, codigo: codigo.trim().toUpperCase(), bloques, turno, sede, docente: docente.trim() || undefined };
    const e = validarComision(datos);
    setErrores(e);
    if (e.length === 0) onGuardar({ ...inicial, ...datos, id: inicial?.id ?? nuevoId() });
  };

  return (
    <form
      className="editor-comision"
      onSubmit={(e) => {
        e.preventDefault();
        guardar();
      }}
    >
      <div className="ec-campos">
        <label>
          Código de curso
          <input value={codigo} onChange={(e) => setCodigo(e.target.value)} placeholder="K3051" autoFocus required />
        </label>
        <label>
          Sede
          <select value={sede} onChange={(e) => setSede(e.target.value as Sede)}>
            {SEDES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Turno
          <select value={turno} onChange={(e) => setTurnoManual(e.target.value as Turno)}>
            {TURNOS.map((t) => (
              <option key={t} value={t}>
                {t[0].toUpperCase() + t.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <label>
          Docente <span className="muted">(opcional)</span>
          <input value={docente} onChange={(e) => setDocente(e.target.value)} />
        </label>
      </div>

      <div className="ec-horarios">
        {filas.map((f, i) => (
          <div key={i} className="ec-fila">
            <select value={f.dia} onChange={(e) => cambiarFila(i, { dia: e.target.value as Dia })} aria-label="Día">
              {DIAS.map((d) => (
                <option key={d} value={d}>
                  {NOMBRE_DIA[d]}
                </option>
              ))}
            </select>
            <input type="time" step={300} value={f.inicio} onChange={(e) => cambiarFila(i, { inicio: e.target.value })} aria-label="Inicio" required />
            <span>a</span>
            <input type="time" step={300} value={f.fin} onChange={(e) => cambiarFila(i, { fin: e.target.value })} aria-label="Fin" required />
            {filas.length > 1 && (
              <button type="button" className="icono" onClick={() => setFilas((fs) => fs.filter((_, j) => j !== i))} aria-label="Quitar este día">
                ✕
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="link"
          onClick={() => setFilas((fs) => [...fs, { ...(fs[fs.length - 1] ?? { inicio: '19:00', fin: '22:45' }), dia: siguienteDia(fs[fs.length - 1]?.dia) }])}
        >
          + Otro día
        </button>
      </div>

      {errores.map((e) => (
        <p key={e} className="warn">
          {e}
        </p>
      ))}
      <div className="acciones">
        <button type="submit" className="primario">
          {inicial ? 'Guardar cambios' : 'Agregar comisión'}
        </button>
        <button type="button" onClick={onCancelar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

function siguienteDia(d?: Dia): Dia {
  if (!d) return 'lu';
  const i = DIAS.indexOf(d);
  return DIAS[Math.min(i + 2, DIAS.length - 1)];
}
