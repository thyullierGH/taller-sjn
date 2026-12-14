// Datos de ejemplo: cuando esté el backend, reemplazar por una llamada a la API.
import { HORAS } from "./constantes";
import { HOY, addDays, esDomingo, toKey } from "../utils/fechas";

const AUTOS = [
  ["Yaris", "Toyota Yaris (2019)"], ["Amarok", "VW Amarok V6 (2020)"], ["Corolla", "Toyota Corolla (2018)"],
  ["Hilux", "Toyota Hilux SRX (2022)"], ["Focus", "Ford Focus (2016)"], ["Ranger", "Ford Ranger XLT (2021)"],
  ["Duster", "Renault Duster (2020)"], ["208", "Peugeot 208 (2022)"], ["Cruze", "Chevrolet Cruze (2019)"],
  ["Onix", "Chevrolet Onix (2021)"], ["Kicks", "Nissan Kicks (2021)"], ["Toro", "Fiat Toro (2022)"],
];
const TRABAJOS = [
  "Service Oficial 30.000km", "Cambio de pastillas de freno", "Alineación y balanceo", "Cambio de aceite y filtros",
  "Diagnóstico de motor", "Cambio de correa de distribución", "Revisión pre-VTV", "Cambio de amortiguadores",
];
const CLIENTES = [
  ["Marcos Benítez", "+54 9 11 5544-3322"], ["Lucía Fernández", "+54 9 11 6021-8890"], ["Gonzalo Pérez", "+54 9 11 4433-1209"],
  ["Sofía Aguirre", "+54 9 11 5712-0045"], ["Julián Romero", "+54 9 11 6350-7781"],
];

export function generarTurnos() {
  const lista = [];
  let id = 1;
  const base = new Date();
  for (let off = -45; off <= 60; off++) {
    const d = addDays(base, off);
    if (esDomingo(d)) continue;
    let n = (d.getDate() * 5 + d.getMonth()) % 4;
    if (off === 0) n = Math.max(n, 2);
    for (let i = 0; i < n; i++) {
      const s = d.getDate() + d.getMonth() + i * 2;
      const [modelo, vehiculo] = AUTOS[s % AUTOS.length];
      const [cliente, telefono] = CLIENTES[(s + i) % CLIENTES.length];
      const fecha = toKey(d);
      lista.push({
        id: id++, fecha, hora: HORAS[(d.getDate() + i * 2) % HORAS.length],
        modelo, vehiculo, patente: `AE ${100 + ((s * 37) % 900)} LM`,
        trabajo: TRABAJOS[(s * 3) % TRABAJOS.length], cliente, telefono,
        estado: fecha < HOY ? "Terminado" : "Pendiente",
      });
    }
  }
  return lista;
}
