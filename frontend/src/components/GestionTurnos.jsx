import { useCallback, useEffect, useRef, useState } from "react";
import Encabezado from "./Encabezado";
import Calendario from "./Calendario";
import PanelDia from "./PanelDia";
import FormTurno from "./FormTurno";
import Historial from "./Historial";
import ModalEntrega from "./ModalEntrega";
import ConfigurarWhatsApp from "./ConfigurarWhatsApp";
import { api, urlPdf } from "../services/api";
import { descargarFichaPdf } from "../services/pdfFicha";
import { HOY, addDays, fromKey, toKey } from "./utils/fechas";

export default function GestionTurnos({ usuario, onLogout }) {
  const [seleccionado, setSeleccionado] = useState(HOY);
  const [conteos, setConteos] = useState({}); // { "YYYY-MM-DD": cantidad } del mes visible
  const [turnos, setTurnos] = useState([]); // turnos del día seleccionado
  const [activosHoy, setActivosHoy] = useState(null);
  const [aviso, setAviso] = useState(null); // { texto, error?, pdfId? }
  const [modal, setModal] = useState(null); // { tipo: "nuevo" | "editar" | "entrega" | "historial", ... }
  const revision = useRef(0);
  const [modo, setModo] = useState(null);

  const falla = (e) => setAviso({ texto: e.message, error: true });

  const cargar = useCallback(async (dia) => {
    const version = ++revision.current;
    try {
      const [cal, lista] = await Promise.all([api(`turnos/calendario?mes=${dia.slice(0, 7)}`), api(`turnos/dia/${dia}`)]);
      if (version !== revision.current) return; // llegó una respuesta vieja
      const mapa = Object.fromEntries(cal.map((c) => [c.fecha, c.cantidad]));
      setConteos(mapa);
      setTurnos(lista);
      if (dia.slice(0, 7) === HOY.slice(0, 7)) setActivosHoy(mapa[HOY] ?? 0);
    } catch (e) {
      setAviso({ texto: e.message, error: true });
    }
  }, []);

  useEffect(() => { cargar(seleccionado); }, [seleccionado, cargar]);
  const pdfId = aviso?.pdfId;
  useEffect(() => {
    if (!pdfId || !urlPdf(pdfId)) return;
    let activo = true;
    let espera;
    const limite = Date.now() + 45000;
    async function actualizar() {
      try {
        const [ficha, whatsapp] = await Promise.all([
          api(`fichas/turno/${pdfId}`),
          modo?.demo ? api("whatsapp-prueba").catch(() => null) : null,
        ]);
        if (!activo) return;
        let texto = "Ficha archivada. PDF en cola de WhatsApp.";
        if (ficha.estado_whatsapp === "Aceptado por Meta") {
          texto = "Ficha archivada. Meta registró el envío. La entrega al celular sigue sin confirmación.";
        } else if (whatsapp?.ultimoError) {
          texto = "Ficha archivada. Último error de WhatsApp: " + whatsapp.ultimoError;
        } else if ((whatsapp && !whatsapp.activo) || (modo && !modo.demo && !modo.whatsappActivo)) {
          texto = "Ficha archivada. PDF en cola. WhatsApp está desconectado.";
        }
        setAviso((actual) => actual?.pdfId === pdfId ? { ...actual, texto } : actual);
        if (ficha.estado_whatsapp === "Pendiente" && Date.now() < limite) {
          espera = setTimeout(actualizar, 3000);
        }
      } catch {
        if (activo && Date.now() < limite) espera = setTimeout(actualizar, 3000);
      }
    }
    void actualizar();
    return () => { activo = false; clearTimeout(espera); };
  }, [pdfId, modo]);
  useEffect(() => {
    api("modo").then((config) => {
      setModo(config);
      if (config.demo && new URLSearchParams(location.search).has("whatsapp")) {
        setModal({ tipo: "whatsapp" });
      }
    }).catch(() => {});
  }, []);

  /* ── Navegación ── */
  const irA = (dia) => (dia === seleccionado ? cargar(dia) : setSeleccionado(dia));
  const moverDia = (n) => irA(toKey(addDays(fromKey(seleccionado), n)));
  const cambiarMes = (delta) => {
    const d = fromKey(seleccionado);
    d.setDate(1);
    d.setMonth(d.getMonth() + delta);
    irA(toKey(d));
  };

  /* ── Acciones ── */
  const abrirEdicion = async (id) => {
    try { setModal({ tipo: "editar", turno: (await api(`turnos/${id}/entrega`)).turno }); } catch (e) { falla(e); }
  };
  const abrirEntrega = async (id) => {
    try {
      const datos = await api(`turnos/${id}/entrega`);
      const whatsapp = modo?.demo ? await api("whatsapp-prueba").catch(() => null) : null;
      const destino = modo?.demo ? whatsapp?.destino || modo.destinatarioPrueba : datos.turno.telefono;
      setModal({ tipo: "entrega", datos, destino, demo: modo?.demo });
    } catch (e) { falla(e); }
  };
  const cancelar = async (id) => {
    if (!window.confirm("¿Cancelar este turno?")) return;
    try {
      await api(`turnos/${id}`, "DELETE");
      setAviso({ texto: "Turno cancelado." });
      cargar(seleccionado);
    } catch (e) { falla(e); }
  };
  // Los formularios muestran ellos mismos el error si estas funciones fallan
  const guardarTurno = async (datos, id) => {
    await api(id ? `turnos/${id}` : "turnos", id ? "PUT" : "POST", datos);
    setModal(null);
    setAviso({ texto: "Turno guardado." });
    irA(datos.fecha);
  };
  const entregar = async (id, ficha) => {
    await api(`turnos/${id}/entregar`, "POST", ficha);
    setModal(null);
    setAviso({ texto: "Ficha archivada. PDF en cola de WhatsApp.", pdfId: id });
    cargar(seleccionado);
    if (!urlPdf(id)) descargarFichaPdf(await api(`fichas/turno/${id}`));
  };

  return (
    <div className="gt">
        <Encabezado usuario={usuario} onLogout={onLogout} onWhatsApp={modo?.demo ? () => setModal({ tipo: "whatsapp" }) : undefined} hoyActivos={activosHoy} onHistorial={() => setModal({ tipo: "historial" })} onNuevo={() => setModal({ tipo: "nuevo" })} />

      {aviso && (
        <div className={`aviso ${aviso.error ? "error" : ""}`} role="status">
          <span>
            {aviso.texto}
            {aviso.pdfId && urlPdf(aviso.pdfId) && <> <a href={urlPdf(aviso.pdfId)}>Descargar PDF</a></>}
          </span>
          <button type="button" aria-label="Cerrar aviso" onClick={() => setAviso(null)}>×</button>
        </div>
      )}

      <main className="gt-main">
        <Calendario
          seleccionado={seleccionado} conteos={conteos}
          onCambiarMes={cambiarMes} onHoy={() => irA(HOY)} onSeleccionar={irA}
        />
        <PanelDia
          fecha={seleccionado} turnos={turnos} onNuevo={() => setModal({ tipo: "nuevo" })} onMover={moverDia}
          onEditar={abrirEdicion} onCancelar={cancelar} onEntregar={abrirEntrega}
        />
      </main>

      <footer className="gt-foot">
        <span>© {new Date().getFullYear()} AutoTurnos Taller Mecánico • Sistema de Operaciones y Bahías</span>
      </footer>

      {(modal?.tipo === "nuevo" || modal?.tipo === "editar") && (
        <FormTurno turno={modal.turno} fechaInicial={seleccionado} onClose={() => setModal(null)} onSave={guardarTurno} />
      )}
      {modal?.tipo === "entrega" && (
        <ModalEntrega datos={modal.datos} destino={modal.destino} demo={modal.demo} onClose={() => setModal(null)} onGuardar={(ficha) => entregar(modal.datos.turno.id, ficha)} />
      )}
      {modal?.tipo === "historial" && <Historial demo={modo?.demo} onClose={() => setModal(null)} />}
      {modal?.tipo === "whatsapp" && <ConfigurarWhatsApp onClose={() => setModal(null)} />}
    </div>
  );
}
