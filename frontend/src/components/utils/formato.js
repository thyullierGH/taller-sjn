export const pesos = (centavos) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(centavos / 100);
export const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const fechaCorta = (iso) => iso.split("-").reverse().join("/");
const ESTADOS_ESPECIALES = { CAMBIO_2: "Se cambió 2 cubiertas", CAMBIO_4: "Se cambió 4 cubiertas", NO_REVISADO: "No revisado" };
export const estadoLegible = (e) => ESTADOS_ESPECIALES[e] ?? capital(e.toLowerCase().replace("_", " "));
