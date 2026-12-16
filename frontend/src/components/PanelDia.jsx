import TurnoCard from "./TurnoCard";
import { CUPOS_POR_DIA, DIAS_LARGO, MESES } from "./data/constantes";
import { HOY, esDomingo, fromKey, pad } from "./utils/fechas";

export default function PanelDia({ fecha, turnos, onNuevo, onMover, onEditar, onCancelar, onEntregar }) {
  const d = fromKey(fecha);
  const domingo = esDomingo(d);
  const libres = Math.max(0, CUPOS_POR_DIA - turnos.length);

  return (
    <aside className="card side">
      <div className="side-top">
        <div>
          <h2>Turnos del día {d.getDate()} de {MESES[d.getMonth()]}</h2>
          <p className="muted">{fecha === HOY ? "Fecha de Hoy seleccionada en el calendario" : DIAS_LARGO[d.getDay()]}</p>
        </div>
        <button className="btn dark sm" disabled={domingo || fecha < HOY} onClick={onNuevo}>+ Agregar Turno</button>
      </div>

      <div className="daynav">
        <button onClick={() => onMover(-1)}>← Día anterior</button>
        <span className="mono fecha_daynav">{pad(d.getDate())} / {pad(d.getMonth() + 1)} / {d.getFullYear()}</span>
        <button onClick={() => onMover(1)}>Día siguiente →</button>
      </div>

      {domingo ? (
        <div className="empty">El taller está cerrado los domingos.</div>
      ) : turnos.length === 0 ? (
        <div className="empty">No hay turnos para este día. Quedan {CUPOS_POR_DIA} cupos libres.</div>
      ) : (
        <div className="list">
          {turnos.map((t) => <TurnoCard key={t.id} turno={t} onEditar={onEditar} onCancelar={onCancelar} onEntregar={onEntregar} />)}
          <p className="muted cupos">{libres} de {CUPOS_POR_DIA} cupos libres</p>
        </div>
      )}
    </aside>
  );
}
