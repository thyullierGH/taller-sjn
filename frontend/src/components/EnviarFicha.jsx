import { urlPdf } from "../services/api";
import { enlaceWhatsApp } from "./utils/whatsapp";

export default function EnviarFicha({ turno, onClose }) {
  const pdf = urlPdf(turno.id);
  const mensaje = `Hola ${turno.nombre}, tu vehículo ${turno.auto} está listo para retirar en SJN Refrigeración. Te adjunto la ficha del trabajo.`;
  const chat = enlaceWhatsApp(turno.telefono, mensaje);

  return (
    <div className="overlay">
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-enviar-ficha">
        <div className="modal-head">
          <h2 id="titulo-enviar-ficha">Ficha archivada</h2>
          <button className="modal-close" type="button" aria-label="Cerrar" onClick={onClose}>×</button>
        </div>
        <p>{turno.nombre} {turno.apellido} · {turno.telefono}</p>
        <ol>
          <li>Descargá el PDF de la ficha.</li>
          <li>Tocá «Abrir chat de WhatsApp» y enviá el mensaje que ya está escrito.</li>
          <li>En el mismo chat, tocá el clip o el botón «+», elegí «Documento», seleccioná el PDF descargado y tocá «Enviar».</li>
        </ol>
        <div className="modal-actions">
          {pdf && <a className="btn ghost" href={pdf}>Descargar PDF</a>}
          {chat && <a className="btn green" href={chat} target="_blank" rel="noopener noreferrer">Abrir chat de WhatsApp</a>}
        </div>
      </section>
    </div>
  );
}
