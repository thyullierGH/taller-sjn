import { enlaceWhatsApp } from "./utils/whatsapp";

export default function TurnoCard({ turno: t, onEditar, onCancelar, onEntregar }) {
  const fecha = t.fecha.split("-").reverse().join("/");
  const recordatorio = enlaceWhatsApp(t.telefono, `Hola ${t.nombre}, te recordamos tu turno en SJN Refrigeración el ${fecha} a las ${t.hora}. Te esperamos.`);
  return (
    <article className="turno">
      <div className="row">
        <strong className="mono hora">{t.hora} HS</strong>
        <span className="estado">Pendiente</span>
        <button className="edit" onClick={() => onEditar(t.id)}>Editar</button>
        <button className="del" onClick={() => onCancelar(t.id)}>Cancelar</button>
      </div>
      <h3>{t.auto}</h3>
      {t.google_sincronizado != null && <small>{t.google_sincronizado ? "En Google Calendar" : "Pendiente de sincronizar con Google Calendar"}</small>}
      <div className="trabajo">
        <small>TRABAJO SOLICITADO</small>
        <p>{t.servicio}</p>
      </div>
      <div className="row cli">
        <span>{t.nombre} {t.apellido}</span>
        <span className="tel mono">{t.telefono}</span>
      </div>
      <button className="btn green" onClick={() => onEntregar(t.id)}>✓ Terminar / Listo</button>
      {recordatorio && <a className="btn ghost" href={recordatorio} target="_blank" rel="noopener noreferrer">Recordar por WhatsApp</a>}
    </article>
  );
}
