import { DIAS_LARGO, MESES } from "./data/constantes";
import { HOY, fromKey } from "./utils/fechas";

export default function Encabezado({ usuario, onLogout, hoyActivos, onHistorial, onNuevo, onWhatsApp, onAgenda }) {
  const hoy = fromKey(HOY);
  return (
    <header className="gt-head">
      <div>
        <div className="gt-eyebrow">SJN Refrigeracion</div>
        <h1>Gestión de Turnos y Taller</h1>
        <p className="gt-sub">
          {DIAS_LARGO[hoy.getDay()]}, {hoy.getDate()} de {MESES[hoy.getMonth()]} {hoy.getFullYear()}
          {hoyActivos !== null && (
            <span className="gt-pill">
              <i className="dot" /> {hoyActivos} turno{hoyActivos === 1 ? "" : "s"} activo{hoyActivos === 1 ? "" : "s"} hoy
            </span>
          )}
        </p>
      </div>
      <div className="gt-actions">
        {onAgenda && <button className="btn ghost" onClick={onAgenda}>Google Calendar</button>}
        <button className="btn ghost" onClick={onHistorial}>Historial</button>
        <button className="btn dark" onClick={onNuevo}>+ Agregar Turno</button>
        {onWhatsApp && <button className="btn ghost" onClick={onWhatsApp}>Configurar WhatsApp</button>}
        {onLogout && <button className="btn logout" onClick={onLogout} title={usuario?.username || usuario?.nombre ? `Sesión: ${usuario.username || usuario.nombre}` : "Cerrar sesión"}>Salir</button>}
      </div>
    </header>
  );
}
