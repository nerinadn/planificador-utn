import { plan } from '../domain/plan';
import { desbloquea } from '../domain/correlatividades';
import type { Correlativas, Materia, Modalidad, Requisitos } from '../domain/types';

// Etapa 1: vista de revisión del JSON del plan contra las fuentes.

const porId = new Map(plan.materias.map((m) => [m.id, m]));
const nombreCorto = (id: string) =>
  porId.get(id)?.numero?.toString() ?? plan.espaciosElectivos.find((s) => s.id === id)?.nombre ?? id;

function Desbloquea({ id }: { id: string }) {
  const d = desbloquea(plan, id);
  if (d.length === 0) return <span className="muted">—</span>;
  return (
    <>
      {d.map((x) => (
        <span
          key={x.id}
          className="chip"
          title={`${porId.get(x.id)?.nombre ?? x.id}: la necesita ${x.requerido} para ${x.para}`}
        >
          {nombreCorto(x.id)}
          {x.requerido === 'aprobada' ? ' (A)' : ''}
          {x.para === 'rendir' ? ' rendir' : ''}
        </span>
      ))}
    </>
  );
}

const DURACION: Record<Modalidad['duracion'], string> = {
  anual: 'Anual',
  '1C': '1° cuat.',
  '2C': '2° cuat.',
  C: 'Cuatrimestral',
};

const ROMANO = ['', 'I', 'II', 'III', 'IV', 'V'];

function modalidadesTexto(mods: Modalidad[]) {
  return mods
    .map((m) => `${DURACION[m.duracion]}${m.horasSemanales != null ? ` · ${m.horasSemanales} h` : ''}`)
    .join(' / ');
}

function Reqs({ r }: { r: Requisitos }) {
  if (r.todasLasPrevias) return <span className="tag">todas las previas aprobadas</span>;
  const lista = (ids: string[]) =>
    ids.length === 0 ? (
      <span className="muted">—</span>
    ) : (
      ids.map((id) => (
        <span key={id} className="chip" title={porId.get(id)?.nombre}>
          {porId.get(id)?.numero} {porId.get(id)?.nombre}
        </span>
      ))
    );
  return (
    <div className="reqs">
      <div>
        <b>C:</b> {lista(r.cursadas)}
      </div>
      <div>
        <b>A:</b> {lista(r.aprobadas)}
      </div>
    </div>
  );
}

const mismaRendir = (c: Correlativas) => JSON.stringify(c.cursar) === JSON.stringify(c.rendir);

function FilaMateria({ m }: { m: Materia }) {
  return (
    <tr>
      <td className="num">{m.numero ?? '—'}</td>
      <td>
        <a href={m.programaUrl} target="_blank" rel="noreferrer">
          {m.nombre}
        </a>
        {m.tipo === 'integradora' && <span className="tag">integradora</span>}
        {m.aConfirmar?.map((t) => (
          <div key={t} className="warn">
            a confirmar: {t}
          </div>
        ))}
        {m.condicionesEspeciales.map((t) => (
          <div key={t} className="nota">
            {t}
          </div>
        ))}
      </td>
      <td className="num">{m.anioFRBA}°</td>
      <td className="num">{m.nivelOrdenanza ? ROMANO[m.nivelOrdenanza] : '—'}</td>
      <td>
        {modalidadesTexto(m.modalidades)}
        {m.horasRelojTotales && <div className="muted">{m.horasRelojTotales} h reloj totales</div>}
      </td>
      <td>
        <Reqs r={m.correlativas.cursar} />
        {!mismaRendir(m.correlativas) && (
          <div className="rendir">
            <b>Para rendir:</b> <Reqs r={m.correlativas.rendir} />
          </div>
        )}
      </td>
      <td>
        <Desbloquea id={m.id} />
      </td>
    </tr>
  );
}

export function RevisionPlan() {
  const anios = [1, 2, 3, 4, 5] as const;
  return (
    <div className="revision">
      <header>
        <h2>Datos del plan</h2>
        <p className="muted">
          Revisión de <code>src/data/plan-2023.json</code> · Ordenanza {plan.meta.ordenanza} · revisado{' '}
          {plan.meta.revisado}. Correlativas: <b>C</b> = cursadas (regularizadas), <b>A</b> = aprobadas. Horas = horas
          cátedra semanales mientras se cursa. Desbloquea: (A) = la pide aprobada. Para rendir se exigen
          aprobadas todas las correlativas (salvo PPS).
        </p>
      </header>

      {anios.map((a) => (
        <section key={a}>
          <h2>{a}° año</h2>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>N°</th>
                  <th>Materia</th>
                  <th>Año FRBA</th>
                  <th>Nivel</th>
                  <th>Duración</th>
                  <th>Correlativas (cursar y rendir)</th>
                  <th>Desbloquea</th>
                </tr>
              </thead>
              <tbody>
                {plan.materias
                  .filter((m) => m.anioFRBA === a)
                  .map((m) => (
                    <FilaMateria key={m.id} m={m} />
                  ))}
                {plan.espaciosElectivos
                  .filter((e) => e.anioFRBA === a)
                  .map((e) => (
                    <tr key={e.id} className="electiva">
                      <td className="num">—</td>
                      <td>{e.nombre}</td>
                      <td className="num">{e.anioFRBA}°</td>
                      <td className="num">—</td>
                      <td>Cuatrimestral · 6 h</td>
                      <td>
                        <Reqs r={plan.categoriasElectivas[e.categoria].correlativas.cursar} />
                      </td>
                      <td>
                        <span className="muted">—</span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {(['3-4', '5'] as const).map((cat) => (
        <section key={cat}>
          <h2>{plan.categoriasElectivas[cat].nombre}</h2>
          <p className="muted">
            Todas cuatrimestrales, 6 h semanales (96 h cátedra). Correlativas comunes:
          </p>
          <Reqs r={plan.categoriasElectivas[cat].correlativas.cursar} />
          <ul className="electivas">
            {plan.electivas
              .filter((e) => e.categoria === cat)
              .map((e) => (
                <li key={e.id}>
                  <a href={e.programaUrl} target="_blank" rel="noreferrer">
                    {e.nombre}
                  </a>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
