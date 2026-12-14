export default function TurnoCard({ turno: t, onEditar, onCancelar, onEntregar }) {
  return (
    <article className="turno">
      <div className="row">
        <strong className="mono hora">{t.hora} HS</strong>
        <span className="estado">Pendiente</span>
        <button className="edit" onClick={() => onEditar(t.id)}>Editar</button>
        <button className="del" onClick={() => onCancelar(t.id)}>Cancelar</button>
      </div>
      <h3>{t.auto}</h3>
      <div className="trabajo">
        <small>TRABAJO SOLICITADO</small>
        <p>{t.servicio}</p>
      </div>
      <div className="row cli">
        <span>{t.nombre} {t.apellido}</span>
        <span className="tel mono">{t.telefono}</span>
      </div>
      <button className="btn green" onClick={() => onEntregar(t.id)}>✓ Terminar / Listo</button>
    </article>
  );
}
