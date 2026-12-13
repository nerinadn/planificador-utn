import { useApp } from './AppContext';

export function ProgresoPanel() {
  const { progreso: p } = useApp();
  return (
    <section className="progreso" aria-label="Progreso">
      <div className="barra" role="progressbar" aria-valuenow={Math.round(p.porcentaje)} aria-valuemin={0} aria-valuemax={100}>
        <div className="barra-ok" style={{ width: `${p.porcentaje}%` }} />
        <div className="barra-reg" style={{ width: `${(p.regulares / p.total) * 100}%` }} />
      </div>
      <div className="stats">
        <div>
          <b>{p.porcentaje.toFixed(1)}%</b>
          <span>aprobado ({p.aprobadas}/{p.total})</span>
        </div>
        <div>
          <b>{p.promedio != null ? p.promedio.toFixed(2) : '—'}</b>
          <span>promedio</span>
        </div>
        <div>
          <b>{p.regulares}</b>
          <span>regulares</span>
        </div>
        <div>
          <b>{p.cursando}</b>
          <span>cursando</span>
        </div>
      </div>
      <div className="electivas-prog">
        {p.electivas.map((e) => (
          <span key={e.anioFRBA} className={`pill ${e.aprobadas >= e.requeridas ? 'ok' : ''}`}>
            Electivas {e.anioFRBA}°: {e.aprobadas}/{e.requeridas}
            {e.enCurso > 0 && ` (+${e.enCurso} en curso)`}
          </span>
        ))}
      </div>
    </section>
  );
}
