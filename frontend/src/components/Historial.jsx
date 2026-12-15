import { useEffect, useState } from "react";
import { api, urlPdf } from "../services/api";
import { descargarFichaPdf } from "../services/pdfFicha";
import { estadoLegible, fechaCorta, pesos } from "./utils/formato";
import { enlaceWhatsApp } from "./utils/whatsapp";

export default function Historial({ onClose, demo }) {
  const [lista, setLista] = useState(null);
  const [busqueda, setBusqueda] = useState("");
  const [ficha, setFicha] = useState(null);
  const [error, setError] = useState("");
  const [eliminando, setEliminando] = useState(false);

  useEffect(() => {
    api("turnos/historial/lista").then(setLista).catch((e) => setError(e.message));
  }, []);

  const abrir = async (id) => {
    try { setFicha(await api(`fichas/turno/${id}`)); setError(""); } catch (e) { setError(e.message); }
  };

  const q = busqueda.trim().toLowerCase();
  async function eliminar(fichaActual) {
    if (eliminando || !window.confirm(`¿Eliminar la ficha de ${fichaActual.auto} del historial? Esta acción es definitiva.`)) return;
    setEliminando(true);
    setError("");
    try {
      await api(`fichas/turno/${fichaActual.turno_id}`, "DELETE");
      setLista((actual) => (actual ?? []).filter((turno) => turno.id !== fichaActual.turno_id));
      setFicha(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setEliminando(false);
    }
  }
  const filtrados = (lista ?? []).filter((t) => `${t.nombre} ${t.apellido} ${t.auto}`.toLowerCase().includes(q));
  const titulo = ficha ? (ficha.tipo === "SERVICE" ? "Ficha de service" : "Ficha de reparación") : "Historial de entregas";

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal wide" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{titulo}</h2>
          <button type="button" className="modal-close" aria-label="Cerrar" onClick={onClose}>×</button>
        </div>
        {error && <p className="err">{error}</p>}

        {ficha ? (
          <DetalleFicha ficha={ficha} demo={demo} eliminando={eliminando} onEliminar={() => eliminar(ficha)} onVolver={() => setFicha(null)} onEnviar={async () => {
            try {
              await api(`whatsapp-prueba/ficha/${ficha.turno_id}`, "POST", {});
              await abrir(ficha.turno_id);
            } catch (e) { setError(e.message); }
          }} />
        ) : (
          <>
            <label>Buscar por cliente o auto
              <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
            </label>
            <div className="hist">
              {lista === null && !error ? (
                <p className="muted">Cargando…</p>
              ) : filtrados.length === 0 ? (
                <p className="muted">Sin entregas para mostrar.</p>
              ) : (
                filtrados.map((t) => (
                  <button key={t.id} type="button" className="hist-fila" onClick={() => abrir(t.id)}>
                    <span><strong>{t.auto}</strong><small>{t.nombre} {t.apellido}</small></span>
                    <span className="mono">{fechaCorta(t.fecha)}</span>
                  </button>
                ))
              )}
            </div>
            <div className="modal-actions"><button className="btn dark" onClick={onClose}>Cerrar</button></div>
          </>
        )}
      </div>
    </div>
  );
}

function DetalleFicha({ ficha: f, onVolver, demo, onEnviar, onEliminar, eliminando }) {
  const pdf = urlPdf(f.turno_id);
  const avisoRetiro = enlaceWhatsApp(f.telefono, `Hola ${f.nombre}, tu vehículo ${f.auto} está listo para retirar en SJN Refrigeración. Te adjunto la ficha del trabajo.`);
  const proximo = [f.proximo_service_fecha && fechaCorta(f.proximo_service_fecha), f.proximo_service_km != null && `${f.proximo_service_km} km`]
    .filter(Boolean).join(" — ") || "Sin indicar";

  return (
    <div className="detalle-ficha">
      <div className="ficha-resumen">
        <div className="ficha-resumen-top">
          <strong>{f.auto}</strong>
          <span className="mono">{fechaCorta(f.fecha)}{f.km != null && ` — ${f.km} km`}</span>
        </div>
        <span>{f.nombre} {f.apellido} — {f.telefono}</span>
        <span>Motivo: {f.servicio}</span>
      </div>

      {f.detalle.map((d, i) => (
        <div key={i} className="fila"><span>{d.concepto}</span><b data-estado={d.estado}>{estadoLegible(d.estado)}</b></div>
      ))}
      {f.tipo === "SERVICE" && <p>Próximo service: {proximo}</p>}

      {f.items.length > 0 && (
        <ul className="ficha-items">
          {f.items.map((i, k) => (
            <li key={k}>
              <span>{i.clase === "TRABAJO" ? "Trabajo" : "Repuesto"} — {i.descripcion}{i.cantidad > 1 && ` x${i.cantidad}`}</span>
              <span className="mono">{pesos(i.cantidad * i.centavos)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="ficha-total">
        <strong>Total</strong>
        <strong>{f.items.length ? pesos(f.total_centavos) : "Sin importes registrados"}</strong>
      </p>

      {f.observaciones && <p className="muted">Observaciones: {f.observaciones}</p>}
      <p className="muted">WhatsApp: {f.estado_whatsapp === "Aceptado por Meta"
        ? "Aceptado por Meta. Entrega al celular sin confirmar."
        : f.estado_whatsapp}</p>

      <div className="modal-actions">
        <button type="button" className="btn ghost" onClick={onEliminar} disabled={eliminando}>
          {eliminando ? "Eliminando…" : "Eliminar del historial"}
        </button>
        {demo && f.estado_whatsapp === "Sin confirmación registrada" && (
          <button type="button" className="btn ghost" onClick={onEnviar}>Enviar PDF al número de prueba</button>
        )}
        {pdf ? <a className="btn ghost" href={pdf}>Descargar PDF</a> : <button type="button" className="btn ghost" onClick={() => descargarFichaPdf(f)}>Descargar PDF</button>}
        {avisoRetiro && <a className="btn ghost" href={avisoRetiro} target="_blank" rel="noopener noreferrer">Abrir WhatsApp del cliente</a>}
        <button type="button" className="btn ghost" onClick={onVolver}>Volver al historial</button>
      </div>
      {avisoRetiro && <p className="muted">Para enviar la ficha desde tu WhatsApp, descargá el PDF y adjuntalo en el chat del cliente.</p>}
    </div>
  );
}
