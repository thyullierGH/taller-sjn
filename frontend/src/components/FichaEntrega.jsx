import { useState } from "react";
import { HOY } from "./utils/fechas";
import { pesos } from "./utils/formato";

const MAX_ITEMS = 60;
let contador = 0;
const itemVacio = () => ({ uid: ++contador, clase: "TRABAJO", descripcion: "", cantidad: "1", precio: "" });
const centavos = (v) => Math.round(Number(v) * 100);

// conceptos: [{ id, nombre }] y opciones: [{ valor, texto }] de GET turnos/:id/entrega
// alGuardar(ficha): async. Si falla, el error se muestra acá.
export default function FichaEntrega({ conceptos, opciones, tipoInicial = "SERVICE", alGuardar, alCancelar }) {
  const [tipo, setTipo] = useState(tipoInicial);
  const [fecha, setFecha] = useState(HOY);
  const [km, setKm] = useState("");
  const [estados, setEstados] = useState({});
  const [proxFecha, setProxFecha] = useState("");
  const [proxKm, setProxKm] = useState("");
  const [precioService, setPrecioService] = useState("");
  const [items, setItems] = useState(() => (tipoInicial === "SERVICE" ? [] : [itemVacio()]));
  const [observaciones, setObservaciones] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);

  const esService = tipo === "SERVICE";
  // Cada concepto puede traer sus propias opciones (ej.: cubiertas) y su estado inicial.
  const opcionesDe = (c) => c.opciones ?? opciones;
  const estadoDe = (c) => estados[c.id] ?? c.estado_inicial ?? "NO_REALIZADO";

  // Conceptos de cobro: el precio del service (si hay) + trabajos y repuestos
  const itemsCobro = [
    ...(esService && precioService !== ""
      ? [{ clase: "TRABAJO", descripcion: "Precio del service", cantidad: 1, centavos: centavos(precioService) }]
      : []),
    ...items.map((i) => ({ clase: i.clase, descripcion: i.descripcion.trim(), cantidad: Number(i.cantidad), centavos: centavos(i.precio) })),
  ];
  const total = itemsCobro.reduce((s, i) => s + i.cantidad * i.centavos, 0);

  const cambiarTipo = (nuevo) => {
    setTipo(nuevo);
    if (nuevo !== "SERVICE" && items.length === 0) setItems([itemVacio()]);
  };
  const editarItem = (uid, campo, valor) => setItems((l) => l.map((i) => (i.uid === uid ? { ...i, [campo]: valor } : i)));

  async function enviar(e) {
    e.preventDefault();
    if (itemsCobro.length > MAX_ITEMS) return setError("La ficha admite hasta 60 conceptos de cobro.");
    if (!esService && itemsCobro.length === 0) return setError("Agregá al menos un trabajo o repuesto para describir la reparación.");
    setEnviando(true);
    try {
      await alGuardar({
        tipo, fecha, km: km === "" ? null : Number(km), items: itemsCobro,
        detalle: esService ? conceptos.map((c) => ({ concepto_id: c.id, estado: estadoDe(c) })) : [],
        proximo_service_fecha: (esService && proxFecha) || null,
        proximo_service_km: esService && proxKm !== "" ? Number(proxKm) : null,
        observaciones,
      });
    } catch (err) {
      setError(err.message);
      setEnviando(false);
    }
  }

  return (
    <form className="ficha" onSubmit={enviar}>
      <label>
        Tipo de ficha
        <select value={tipo} onChange={(e) => cambiarTipo(e.target.value)}>
          <option value="SERVICE">Service</option>
          <option value="REPARACION">Reparación</option>
        </select>
      </label>

      <div className="f2">
        <label>Fecha del trabajo<input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required /></label>
        <label>Kilometraje<input type="number" min="0" max="2147483647" value={km} onChange={(e) => setKm(e.target.value)} required={esService} /></label>
      </div>

      {esService && (
        <>
          <fieldset className="ficha-controles">
            <legend>Controles del service</legend>
            {conceptos.map((c) => {
              const { id, nombre } = c;
              const estado = estadoDe(c);
              return (
                <div key={id} className="control">
                  <label htmlFor={`control-${id}`}>{nombre}</label>
                  <select
                    id={`control-${id}`} value={estado} data-estado={estado}
                    onChange={(e) => { const nuevo = e.target.value; setEstados((a) => ({ ...a, [id]: nuevo })); }}
                  >
                    {opcionesDe(c).map(({ valor, texto }) => <option key={valor} value={valor}>{texto}</option>)}
                  </select>
                </div>
              );
            })}
          </fieldset>

          <div className="f2">
            <label>Próximo service — fecha<input type="date" value={proxFecha} onChange={(e) => setProxFecha(e.target.value)} /></label>
            <label>Próximo service — km<input type="number" min="0" max="2147483647" value={proxKm} onChange={(e) => setProxKm(e.target.value)} /></label>
          </div>
          <label>
            Precio del service (ARS)
            <input type="number" min="0" max="9999999.99" step="0.01" value={precioService} onChange={(e) => setPrecioService(e.target.value)} />
          </label>
        </>
      )}

      <section className="ficha-costos">
        <h3>Trabajos y repuestos</h3>
        {items.map((i) => (
          <fieldset key={i.uid} className="ficha-item">
            <label className="desc">Descripción
              <input maxLength={180} required value={i.descripcion} onChange={(e) => editarItem(i.uid, "descripcion", e.target.value)} />
            </label>
            <label>Tipo
              <select value={i.clase} onChange={(e) => editarItem(i.uid, "clase", e.target.value)}>
                <option value="TRABAJO">Trabajo / mano de obra</option>
                <option value="REPUESTO">Repuesto</option>
              </select>
            </label>
            <label>Cantidad
              <input type="number" min="1" max="999" required value={i.cantidad} onChange={(e) => editarItem(i.uid, "cantidad", e.target.value)} />
            </label>
            <label>Precio unitario (ARS)
              <input type="number" min="0" max="9999999.99" step="0.01" required value={i.precio} onChange={(e) => editarItem(i.uid, "precio", e.target.value)} />
            </label>
            <button type="button" className="quitar" onClick={() => setItems((l) => l.filter((x) => x.uid !== i.uid))}>Quitar</button>
          </fieldset>
        ))}
        <button type="button" className="btn ghost" onClick={() => setItems((l) => [...l, itemVacio()])}>Agregar trabajo o repuesto</button>
      </section>

      <p className="ficha-total">
        <strong>Total</strong>
        <strong>{itemsCobro.length ? pesos(total) : "Sin importes registrados"}</strong>
      </p>

      <label>
        Observaciones
        <textarea maxLength={250} value={observaciones} onChange={(e) => setObservaciones(e.target.value)} />
      </label>

      {error && <p className="err">{error}</p>}
      <div className="modal-actions">
        <button type="button" className="btn ghost" onClick={alCancelar}>Cancelar</button>
        <button type="submit" className="btn dark" disabled={enviando}>Archivar y enviar PDF</button>
      </div>
    </form>
  );
}
