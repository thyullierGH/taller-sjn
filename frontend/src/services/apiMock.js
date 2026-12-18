// Backend de prueba en memoria: responde igual que las rutas /api del taller.
import { HORAS } from "../components/data/constantes";
import { HOY, addDays, esDomingo, fromKey, toKey } from "../components/utils/fechas";

const CONCEPTOS = [
  "Cambio de aceite", "Filtro de aceite", "Filtro de aire", "Filtro de combustible", "Filtro Polen AC",
  "Líquido de frenos", "Aceite Caja", "Alineación", "Balanceo",
  "Rotación", "Distribuicion","Cambio de cubiertas","Cambio pastilla freno","Rectificar campana y cinta", "Distribución", "Cambio refrigerante",
].map((nombre, i) => ({ id: i + 1, nombre }));
const OPCIONES_CUBIERTAS = [
  { valor: "CAMBIO_2", texto: "Se cambió 2 cubiertas" },
  { valor: "CAMBIO_4", texto: "Se cambió 4 cubiertas" },
  { valor: "NO_REVISADO", texto: "No revisado" },
];
const CONCEPTOS_FORM = CONCEPTOS.map((c) => (/cubiertas/i.test(c.nombre) ? { ...c, opciones: OPCIONES_CUBIERTAS, estado_inicial: "NO_REVISADO" } : c));
const OPCIONES = [
  { valor: "REALIZADO", texto: "Realizado" },
  { valor: "NO_REALIZADO", texto: "No realizado" },
];
const AUTOS = ["Toyota Yaris (2019)", "VW Amarok V6 (2020)", "Toyota Corolla (2018)", "Toyota Hilux SRX (2022)", "Ford Focus (2016)", "Ford Ranger XLT (2021)", "Renault Duster (2020)", "Peugeot 208 (2022)", "Chevrolet Cruze (2019)", "Nissan Kicks (2021)"];
const SERVICIOS = ["Service", "Service", "Cambio de pastillas de freno", "Alineación y balanceo", "Diagnóstico de motor", "Cambio de embrague"];
const CLIENTES = [
  ["Marcos", "Benítez", "+54 9 11 5544-3322"], ["Lucía", "Fernández", "+54 9 11 6021-8890"], ["Gonzalo", "Pérez", "+54 9 11 4433-1209"],
  ["Sofía", "Aguirre", "+54 9 11 5712-0045"], ["Julián", "Romero", "+54 9 11 6350-7781"],
];

const turnos = [];
let ultimoId = 0;

const armarFicha = (t, b) => ({
  turno_id: t.id, tipo: b.tipo, auto: t.auto, nombre: t.nombre, apellido: t.apellido, telefono: t.telefono, servicio: t.servicio,
  fecha: b.fecha, km: b.km, observaciones: b.observaciones || "",
  proximo_service_fecha: b.proximo_service_fecha, proximo_service_km: b.proximo_service_km,
  detalle: b.detalle.map((d) => ({ concepto: CONCEPTOS.find((c) => c.id === d.concepto_id)?.nombre ?? "", estado: d.estado })),
  items: b.items, total_centavos: b.items.reduce((s, i) => s + i.cantidad * i.centavos, 0),
  estado_whatsapp: "Sin confirmación registrada",
});

(function sembrar() {
  const base = fromKey(HOY);
  for (let off = -20; off <= 45; off++) {
    const d = addDays(base, off);
    if (esDomingo(d)) continue;
    let n = (d.getDate() * 5 + d.getMonth()) % 4;
    if (off === 0) n = Math.max(n, 2);
    for (let i = 0; i < n; i++) {
      const s = d.getDate() + d.getMonth() + i * 2;
      const [nombre, apellido, telefono] = CLIENTES[(s + i) % CLIENTES.length];
      const t = {
        id: ++ultimoId, nombre, apellido, telefono, auto: AUTOS[s % AUTOS.length], fecha: toKey(d),
        hora: HORAS[(d.getDate() + i * 2) % HORAS.length], servicio: SERVICIOS[s % SERVICIOS.length], ficha: null,
      };
      if (t.fecha < HOY) {
        t.ficha = armarFicha(t, {
          tipo: "SERVICE", fecha: t.fecha, km: 40000 + s * 1000, observaciones: "",
          items: [{ clase: "TRABAJO", descripcion: "Precio del service", cantidad: 1, centavos: 12000000 }],
          detalle: CONCEPTOS.map((c) => ({ concepto_id: c.id, estado: /cubiertas/i.test(c.nombre) ? "CAMBIO_4" : "REALIZADO" })),
          proximo_service_fecha: null, proximo_service_km: null,
        });
      }
      turnos.push(t);
    }
  }
})();

const datos = ({ id, nombre, apellido, telefono, auto, fecha, hora, servicio }) => ({ id, nombre, apellido, telefono, auto, fecha, hora, servicio });
function buscar(id) {
  const t = turnos.find((x) => x.id === Number(id));
  if (!t) throw new Error("Turno no encontrado");
  return t;
}
function validar(b) {
  for (const k of ["nombre", "apellido", "telefono", "auto", "fecha", "hora", "servicio"]) {
    if (!String(b[k] ?? "").trim()) throw new Error("Completá todos los campos del turno.");
  }
}

export async function apiMock(ruta, method = "GET", body) {
  await new Promise((r) => setTimeout(r, 120)); // latencia simulada
  const [path, query = ""] = ruta.split("?");
  const [a, b, c] = path.split("/");
  const pendientes = turnos.filter((t) => !t.ficha);

  if (a === "turnos") {
    if (b === "calendario") {
      const mes = new URLSearchParams(query).get("mes");
      const cuenta = {};
      pendientes.filter((t) => t.fecha.startsWith(mes)).forEach((t) => { cuenta[t.fecha] = (cuenta[t.fecha] || 0) + 1; });
      return Object.entries(cuenta).map(([fecha, cantidad]) => ({ fecha, cantidad }));
    }
    if (b === "dia") return pendientes.filter((t) => t.fecha === c).sort((x, y) => x.hora.localeCompare(y.hora)).map(datos);
    if (b === "historial") {
      return turnos.filter((t) => t.ficha).sort((x, y) => y.fecha.localeCompare(x.fecha))
        .map(({ id, nombre, apellido, auto, fecha }) => ({ id, nombre, apellido, auto, fecha }));
    }
    if (!b && method === "POST") {
      validar(body);
      const t = { ...datos({ id: ++ultimoId, ...body }), ficha: null };
      turnos.push(t);
      return datos(t);
    }
    const t = buscar(b);
    if (c === "entrega") return { turno: datos(t), conceptos: CONCEPTOS_FORM, opciones: OPCIONES };
    if (c === "entregar" && method === "POST") { t.ficha = armarFicha(t, body); return { ok: true }; }
    if (method === "PUT") { validar(body); Object.assign(t, datos({ id: t.id, ...body })); return datos(t); }
    if (method === "DELETE") { turnos.splice(turnos.indexOf(t), 1); return { ok: true }; }
  }
  if (a === "fichas" && b === "turno") {
    const t = buscar(c);
    if (!t.ficha) throw new Error("Ese turno todavía no tiene ficha.");
    return structuredClone(t.ficha);
  }
  throw new Error("Ruta no disponible en modo de prueba");
}
