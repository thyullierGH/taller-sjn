import { useState } from "react";
import { api, USAR_MOCK } from "../services/api";

export default function SuscribirAgenda({ onClose }) {
  const [enlace, setEnlace] = useState("");
  const [estado, setEstado] = useState("");
  const [cargando, setCargando] = useState(false);

  async function copiar() {
    setCargando(true);
    try {
      const url = enlace || new URL((await api("agenda/enlace", "POST")).ruta, location.origin).href;
      setEnlace(url);
      try {
        await navigator.clipboard.writeText(url);
        setEstado("Enlace copiado.");
      } catch {
        setEstado("Seleccioná y copiá el enlace que aparece abajo.");
      }
    } catch (error) {
      setEstado(error.message);
    } finally {
      setCargando(false);
    }
  }

  return (
    <div className="overlay">
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="titulo-agenda">
        <div className="modal-head">
          <h2 id="titulo-agenda">Google Calendar</h2>
          <button type="button" className="modal-close" aria-label="Cerrar" onClick={onClose}>×</button>
        </div>
        <ol>
          <li>Copiá el enlace del calendario.</li>
          <li>Desde una computadora, abrí Google Calendar y pegalo en «Otros calendarios → Desde una URL».</li>
          <li>En el celular, activá «Turnos del taller» en la misma cuenta de Google.</li>
        </ol>
        <p>El enlace muestra horarios y duración. Los cambios aparecen cuando Google vuelve a consultar el calendario.</p>
        {estado && <p role="status">{estado}</p>}
        {enlace && <label>Enlace del calendario<input value={enlace} readOnly onFocus={(e) => e.target.select()} /></label>}
        <div className="modal-actions">
          <button type="button" className="btn dark" disabled={cargando || USAR_MOCK} onClick={copiar}>Copiar enlace del calendario</button>
        </div>
      </section>
    </div>
  );
}
