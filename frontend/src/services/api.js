import { apiMock } from "./apiMock";

// El modo de ejemplo se habilita explícitamente con VITE_API_MOCK=true.
export const USAR_MOCK = import.meta.env.VITE_API_MOCK === "true";

export async function api(ruta, method = "GET", body) {
  if (USAR_MOCK) return apiMock(ruta, method, body);
  const res = await fetch(`/api/${ruta}`, {
    method,
    headers: {
      "Content-Type": "application/json",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) window.dispatchEvent(new Event("taller:sesion-vencida"));
  if (!res.ok) throw Object.assign(new Error(data.error || "No se pudo completar la operación"), { errores: data.errores });
  return data;
}

// En modo de ejemplo, el PDF se genera en el navegador.
export const urlPdf = (turnoId) => (USAR_MOCK ? null : `/api/fichas/turno/${turnoId}/pdf`);
