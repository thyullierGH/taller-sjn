import { useCallback, useEffect, useRef, useState } from "react";
import Encabezado from "./Encabezado";
import Calendario from "./Calendario";
import PanelDia from "./PanelDia";
import FormTurno from "./FormTurno";
import Historial from "./Historial";
import ModalEntrega from "./ModalEntrega";
import SuscribirAgenda from "./SuscribirAgenda";
import EnviarFicha from "./EnviarFicha";
import { api, urlPdf } from "../services/api";
import { descargarFichaPdf } from "../services/pdfFicha";
import { HOY, addDays, fromKey, toKey } from "./utils/fechas";
import { enlaceRecordatorio } from "./utils/whatsapp";
import WhatsAppIcon from "./utils/WhatsAppIcon.jsx";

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


  const marcarRecordatorio = async (id) => {
    try {
      await api(`turnos/${id}/recordatorio`, "PATCH");

      setModal(actual => {
        if (actual?.tipo !== "recordatorios") return actual;

        const restantes = actual.turnos.filter(
          turno => turno.id !== id
        );

        return restantes.length
          ? { ...actual, turnos: restantes }
          : null;
      });

      setTurnos(actual =>
        actual.map(turno =>
          turno.id === id
            ? { ...turno, recordatorio_enviado: true }
            : turno
        )
      );

    } catch (e) {
      falla(e);
    }
  };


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
    let vigente = true;
    async function iniciarAgenda() {
      const config = await api("modo");
      if (!vigente) return;
      setModo(config);
      const fecha = toKey(addDays(fromKey(HOY), 1));
      const lista = await api(`turnos/dia/${fecha}`);
      const pendientes = lista.filter(turno => !turno.recordatorio_enviado);
      if (vigente && pendientes.length) {
        setModal(actual => actual ?? { tipo: "recordatorios", fecha, turnos: pendientes });
      }
    }
    void iniciarAgenda().catch(() => {});
    return () => { vigente = false; };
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
      setModal({ tipo: "entrega", datos, destino,
        automatico: modo?.demo ? whatsapp?.activo : modo?.whatsappActivo });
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
  const entregar = async (turno, ficha, automatico) => {
    await api(`turnos/${turno.id}/entregar`, "POST", ficha);
    const mostrarEnvioManual = !automatico && Boolean(urlPdf(turno.id));
    setModal(mostrarEnvioManual ? { tipo: "enviar-ficha", turno } : null);
    setAviso({ texto: automatico ? "Ficha archivada. PDF en cola de WhatsApp." : "Ficha archivada.", pdfId: automatico ? turno.id : null });
    cargar(seleccionado);
    if (!urlPdf(turno.id)) descargarFichaPdf(await api(`fichas/turno/${turno.id}`));
  };

  return (
    <div className="gt">
        <Encabezado onAgenda={() => setModal({ tipo: "agenda" })} usuario={usuario} onLogout={onLogout} hoyActivos={activosHoy} onHistorial={() => setModal({ tipo: "historial" })} onNuevo={() => setModal({ tipo: "nuevo" })} />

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
        <ModalEntrega datos={modal.datos} destino={modal.destino} onClose={() => setModal(null)} onGuardar={(ficha) => entregar(modal.datos.turno, ficha, modal.automatico)} />
      )}
      {modal?.tipo === "agenda" && <SuscribirAgenda onClose={() => setModal(null)} />}
      {modal?.tipo === "enviar-ficha" && <EnviarFicha turno={modal.turno} onClose={() => setModal(null)} />}
      {modal?.tipo === "historial" && <Historial onClose={() => setModal(null)} />}
      {modal?.tipo === "recordatorios" && (
        <div className="overlay">
          <section className="modal wide" role="dialog" aria-modal="true" aria-labelledby="titulo-recordatorios">
            <div className="modal-head">
              <h2 id="titulo-recordatorios">Recordatorios para mañana</h2>
              <button type="button" className="modal-close" aria-label="Cerrar" onClick={() => setModal(null)}>×</button>
            </div>
            <p>Turnos del {modal.fecha.split("-").reverse().join("/")} sin confirmación de un recordatorio automático.</p>
            {modal.turnos.map(turno => {
              const enlace = enlaceRecordatorio(turno);
              return <div className="fila" key={turno.id}>
                <span>{turno.hora} · {turno.nombre} {turno.apellido}</span>
                {enlace ? (
                  <a
                    className="btn ghost"
                    href={enlace}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => marcarRecordatorio(turno.id)}
                  >
                    <WhatsAppIcon />
                    Recordar por WhatsApp
                  </a>
                )
                  : <span>Revisá el teléfono</span>}
              </div>;
            })}
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={() => setModal(null)}>Cerrar</button>
              <button type="button" className="btn dark" onClick={() => { irA(modal.fecha); setModal(null); }}>Ver agenda de mañana</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
