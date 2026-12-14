export const pesos = (centavos) =>
  new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS" }).format(centavos / 100);
export const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const fechaCorta = (iso) => iso.split("-").reverse().join("/");
export const estadoLegible = (e) => capital(e.toLowerCase().replace("_", " "));
