import { useEffect, useState } from "react";
import { api } from "../services/api";

export default function ConfigurarWhatsApp({ onClose }) {
  const [config, setConfig] = useState(null);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  useEffect(() => {
    api("whatsapp-prueba").then(setConfig).catch((e) => setError(e.message));
  }, []);

  async function conectar(e) {
    e.preventDefault();
    const form = e.currentTarget;
    setEnviando(true);
    setError("");
    try {
      const respuesta = await api("whatsapp-prueba/conectar", "POST", Object.fromEntries(new FormData(form)));
      form.reset();
      setResultado(respuesta);
    } catch (err) {
      setError(err.message);
      const primerCampo = Object.keys(err.errores ?? {})[0];
      if (primerCampo) form.elements.namedItem(primerCampo)?.focus();
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="overlay">
      <div className="modal wide" role="dialog" aria-modal="true" aria-labelledby="wa-titulo">
        <div className="modal-head">
          <h2 id="wa-titulo">Configurar WhatsApp</h2>
          <button type="button" className="modal-close" aria-label="Cerrar" onClick={onClose}>×</button>
        </div>
        {error && <p className="err" role="alert">{error}</p>}
        {resultado ? (
          <p role="status">Meta aceptó la prueba para +{resultado.destino}. {resultado.persistente ? "La conexión quedó guardada." : "La conexión quedó activa para esta sesión."}</p>
        ) : config ? (
          <>
            <p>{config.activo ? "Envío habilitado" : "Pendiente de conexión"} · {config.pendientes} fichas en cola</p>
            {config.ultimoError && <p className="err">{config.ultimoError}</p>}
            <form className="ficha" onSubmit={conectar}>
              <div className="f2">
                <label>Phone number ID o URL de /messages<input name="phoneId" defaultValue={config.phoneId} required /></label>
                <label>Versión de Graph<input name="version" defaultValue={config.version} /></label>
                <label>Destinatario de prueba (to)<input name="para" type="tel" defaultValue={config.destino} required /></label>
                <label>Token de acceso<input name="token" type="password" autoComplete="off" required /></label>
                <label>Idioma<input name="idioma" defaultValue={config.idioma || "es_AR"} required /></label>
                <label>Plantilla del PDF<input name="pdf" defaultValue={config.pdf || "auto_listo_con_pdf"} required /></label>
                <label>Plantilla del recordatorio<input name="recordatorio" defaultValue={config.recordatorio || "recordatorio_turno"} required /></label>
              </div>
              <div className="modal-actions">
                <button className="btn dark" type="submit" disabled={enviando}>Conectar y enviar prueba</button>
              </div>
            </form>
          </>
        ) : !error && <p>Cargando configuración…</p>}
      </div>
    </div>
  );
}
