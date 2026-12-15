export function enlaceWhatsApp(telefono, mensaje) {
  const entrada = telefono.trim().replace(/[ ()-]/g, "").replace(/^00/, "+");
  let numero;
  if (entrada.startsWith("+") && !entrada.startsWith("+54")) {
    numero = entrada.slice(1);
  } else {
    let local = entrada.replace(/^\+?54(?=\d{10,})/, "").replace(/^9(?=\d{10}$)/, "").replace(/^0/, "");
    if (local.length === 12) local = local.replace(/^(\d{2,4})15(\d{6,8})$/, "$1$2");
    if (/^\d{10}$/.test(local)) numero = "549" + local;
  }
  if (!numero || !/^[1-9]\d{7,14}$/.test(numero)) return null;
  const texto = encodeURIComponent(mensaje);
  const esMovil = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (esMovil) return `https://wa.me/${numero}?text=${texto}`;
  return `https://web.whatsapp.com/send?phone=${numero}&text=${texto}`;
}

export function enlaceRecordatorio(turno) {
  const fecha = turno.fecha.split("-").reverse().join("/");
  return enlaceWhatsApp(turno.telefono, `Hola ${turno.nombre}, te recordamos tu turno en SJN Refrigeración el ${fecha} a las ${turno.hora}. Te esperamos.`);
}
