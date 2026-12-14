import FichaEntrega from "./FichaEntrega";

// Se abre al tocar "Terminar / Listo". No se cierra al hacer clic afuera
// para no perder lo cargado: solo con la × o con Cancelar.
// datos = respuesta de GET turnos/:id/entrega → { turno, conceptos, opciones }
export default function ModalEntrega({ datos, destino, demo, onClose, onGuardar }) {
  const { turno: t, conceptos, opciones } = datos;
  return (
    <div className="overlay">
      <div className="modal wide" role="dialog" aria-modal="true" aria-label="Ficha de entrega">
        <div className="modal-head">
          <h2>Ficha de entrega</h2>
          <button type="button" className="modal-close" aria-label="Cerrar" onClick={onClose}>×</button>
        </div>

        <div className="ficha-resumen">
          <div className="ficha-resumen-top"><strong>{t.auto}</strong></div>
          <span>Cliente: {t.nombre} {t.apellido} — {t.telefono}</span>
          <span>Motivo: {t.servicio}</span>
          <span>{demo ? "WhatsApp de prueba" : "Destinatario de WhatsApp"}: {destino || "Sin configurar"}</span>
        </div>

        <FichaEntrega
          conceptos={conceptos} opciones={opciones}
          tipoInicial={/\bservice\b/i.test(t.servicio) ? "SERVICE" : "REPARACION"}
          alGuardar={onGuardar} alCancelar={onClose}
        />
      </div>
    </div>
  );
}
