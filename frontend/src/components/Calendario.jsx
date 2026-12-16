import { useMemo } from "react";
import { CUPOS_POR_DIA, DIAS, MESES } from "./data/constantes";
import { HOY, addDays, esDomingo, fromKey, toKey } from "./utils/fechas";

// El mes visible sale del día seleccionado. `conteos` = turnos por día que informa la API.
export default function Calendario({ seleccionado, conteos, onCambiarMes, onHoy, onSeleccionar }) {
  const claveMes = seleccionado.slice(0, 7);
  const mes = useMemo(() => fromKey(`${claveMes}-01`), [claveMes]);
  const diaHoy = (fromKey(HOY).getDay() + 6) % 7; // 0 = LUN ... 6 = DOM

  // Semanas completas, empezando en lunes
  const celdas = useMemo(() => {
    const offset = (mes.getDay() + 6) % 7;
    const diasMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
    const inicio = addDays(mes, -offset);
    const total = Math.ceil((offset + diasMes) / 7) * 7;
    return Array.from({ length: total }, (_, i) => addDays(inicio, i));
  }, [mes]);

  return (
    <section className="card cal">
      <div className="cal-top">
        <div>
          <h2>{MESES[mes.getMonth()]} {mes.getFullYear()}</h2>
          <p className="muted">Selecciona un día para ver o planificar cupos mecánicos</p>
        </div>
        <div className="nav">
          <button aria-label="Mes anterior" onClick={() => onCambiarMes(-1)}>‹</button>
          <button onClick={onHoy}>Hoy</button>
          <button aria-label="Mes siguiente" onClick={() => onCambiarMes(1)}>›</button>
        </div>
      </div>

      <div className="grid">
        {DIAS.map((d, i) => <div key={d} className={`dow ${i === diaHoy ? "hoy" : ""}`}>{d}</div>)}
        {celdas.map((d) => (
          <Dia key={toKey(d)} fecha={d} mes={mes} seleccionado={seleccionado} n={conteos[toKey(d)] || 0} onSeleccionar={onSeleccionar} />
        ))}
      </div>

      <div className="legend">
        <span><i className="dot or" /> Turnos Hoy (Naranja)</span>
        <span><i className="dot navy" /> Otros Días (Azul Marino)</span>
        <span className="mono right">Haz clic en cualquier día para agendar</span>
      </div>
    </section>
  );
}

function Dia({ fecha, mes, seleccionado, n, onSeleccionar }) {
  const k = toKey(fecha);
  const fuera = fecha.getMonth() !== mes.getMonth();
  const cerrado = esDomingo(fecha);
  const esHoy = k === HOY;
  const libres = CUPOS_POR_DIA - n;
  const cls = ["day", fuera && "out", cerrado && "closed", esHoy && "today", k < HOY && "pasado", k === seleccionado && "sel"].filter(Boolean).join(" ");

  return (
    <button className={cls} aria-pressed={k === seleccionado} onClick={() => onSeleccionar(k)}>
      <div className="day-n">
        <span className={esHoy ? "n-hoy" : ""}>{fecha.getDate()}</span>
        {esHoy && <em>HOY</em>}
      </div>
      <div className="chips">
        {cerrado ? (
          <span className="foot">Cerrado</span>
        ) : (
          <>
            {n > 0 && <span className={`chip ${esHoy ? "orange" : ""}`}>{n} {n === 1 ? "turno" : "turnos"}</span>}
            {n === 0 && <span className="foot">Turnos libres</span>}
            {n > 0 && libres > 0 && <span className="foot">{libres} cupo{libres === 1 ? "" : "s"} libre{libres === 1 ? "" : "s"}</span>}
            {libres <= 0 && <span className="foot full">Completo</span>}
          </>
        )}
      </div>
    </button>
  );
}
