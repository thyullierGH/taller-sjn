import { useEffect, useState } from "react";
import { api } from "../services/api";
import { CUPOS_POR_DIA, HORAS } from "./data/constantes";
import { esDomingo, fromKey } from "./utils/fechas";

const TIPOS_TRABAJO = ["Service", "Otros"];

// turno: si viene, el formulario edita ese turno; si no, crea uno nuevo
export default function FormTurno({ turno, fechaInicial, onClose, onSave }) {
  const esServiceInicial = !turno || turno.servicio === "Service";
  const [f, setF] = useState({
    nombre: turno?.nombre ?? "", apellido: turno?.apellido ?? "", telefono: turno?.telefono ?? "+54 9 ",
    auto: turno?.auto ?? "", fecha: turno?.fecha ?? fechaInicial, hora: turno?.hora ?? "",
  });
  const [duracion, setDuracion] = useState(turno?.duracion_minutos ?? 60);
  const [tipo, setTipo] = useState(esServiceInicial ? "Service" : "Otros");
  const [detalle, setDetalle] = useState(esServiceInicial ? "" : turno.servicio);
  const [ocupadas, setOcupadas] = useState([]);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  // Horarios ya tomados en la fecha elegida (sin contar este mismo turno)
  useEffect(() => {
    let vigente = true;
    if (!f.fecha) return;
    api(`turnos/dia/${f.fecha}`)
      .then((lista) => vigente && setOcupadas(lista.filter((t) => t.id !== turno?.id).map((t) => t.hora)))
      .catch(() => vigente && setOcupadas([]));
    return () => { vigente = false; };
  }, [f.fecha, turno?.id]);

  const horas = !f.hora || HORAS.includes(f.hora) ? HORAS : [...HORAS, f.hora].sort();

  const enviar = async (e) => {
    e.preventDefault();
    if (esDomingo(fromKey(f.fecha))) return setError("El taller está cerrado los domingos. Elige otro día.");
    if (ocupadas.length >= CUPOS_POR_DIA) return setError("Ese día ya no tiene cupos libres.");
    if (!f.hora) return setError("Elige un horario.");
    if (tipo === "Otros" && !detalle.trim()) return setError("Escribe qué trabajo se hace.");
    setEnviando(true);
    try {
      await onSave({ ...f, duracion_minutos: Number(duracion), servicio: tipo === "Service" ? "Service" : detalle.trim() }, turno?.id);
    } catch (err) {
      setError(err.message);
      setEnviando(false);
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={enviar}>
        <h2>{turno ? "Editar turno" : "Agregar turno"}</h2>
        <div className="f2">
          <label>Nombre<input value={f.nombre} onChange={set("nombre")} required maxLength={80} /></label>
          <label>Apellido<input value={f.apellido} onChange={set("apellido")} required maxLength={80} /></label>
        </div>
        <div className="f2">
          <label>Teléfono con código de área<input type="tel" value={f.telefono} onChange={set("telefono")} placeholder="+54 9 11 …" required maxLength={25} /></label>
          <label>Auto<input value={f.auto} onChange={set("auto")} placeholder="Ford Ranger XLT (2021)" required maxLength={120} /></label>
        </div>
        <div className="f2">
          <label>Fecha
            <input type="date" value={f.fecha} required onChange={(e) => { setF({ ...f, fecha: e.target.value, hora: "" }); setError(""); }} />
          </label>
          <label>Horario
            <select value={f.hora} onChange={set("hora")}>
              <option value="">Elegir…</option>
              {horas.map((h) => <option key={h} value={h} disabled={ocupadas.includes(h)}>{h}{ocupadas.includes(h) ? " (ocupado)" : ""}</option>)}
            </select>
          </label>
        </div>

        <label>Duración estimada (minutos)
          <input type="number" min="5" max="1440" required value={duracion} onChange={(e) => setDuracion(e.target.value)} />
        </label>

        <div className="campo">
          <span>Trabajo solicitado</span>
          <div className="tipos" role="group" aria-label="Tipo de trabajo">
            {TIPOS_TRABAJO.map((t) => (
              <button key={t} type="button" aria-pressed={tipo === t} onClick={() => { setTipo(t); setError(""); }}>{t}</button>
            ))}
          </div>
          {tipo === "Otros" && (
            <input autoFocus value={detalle} onChange={(e) => setDetalle(e.target.value)}
              placeholder="¿Qué trabajo se hace? Ej: cambio de embrague" aria-label="Detalle del trabajo" />
          )}
        </div>

        {error && <p className="err">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn dark" disabled={enviando}>Guardar turno</button>
        </div>
      </form>
    </div>
  );
}
