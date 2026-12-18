const money = (centavos) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 2 }).format((Number(centavos) || 0) / 100);
const date = (value) => {
  if (!value) return 'Sin indicar';
  const [y, m, d] = String(value).slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : String(value);
};
const clean = (value) => String(value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s{2,}/g, ' ').trim();

// Helvetica usa WinAnsi. Convertimos los caracteres a bytes compatibles con esa codificación.
function winAnsi(text) {
  const special = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };
  return Array.from(String(text)).map((ch) => {
    const n = ch.codePointAt(0);
    const b = special[ch] ?? (n <= 255 ? n : 63);
    return b < 32 || b > 126 ? `\\${b.toString(8).padStart(3, '0')}` : (b === 40 || b === 41 || b === 92 ? `\\${String.fromCharCode(b)}` : String.fromCharCode(b));
  }).join('');
}

export function descargarFichaPdf(f) {
  const W = 595.28, H = 841.89, M = 46;
  const cmds = [];
  let y = H - 48;
  const text = (value, x = M, size = 9, font = 'F1', color = '0.16 0.19 0.23') => {
    cmds.push(`${color} rg BT /${font} ${size} Tf 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm (${winAnsi(clean(value))}) Tj ET`);
  };
  const line = (x1, y1, x2, y2, color = '0.85 0.87 0.89', width = 0.7) => cmds.push(`${color} RG ${width} w ${x1} ${y1} m ${x2} ${y2} l S`);
  const rect = (x, yy, w, h, fill = '0.96 0.97 0.98') => cmds.push(`${fill} rg ${x} ${yy} ${w} ${h} re f`);
  const section = (label) => {
    y -= 20; text(label.toUpperCase(), M, 9, 'F2', '0.20 0.30 0.40'); y -= 7;
    line(M, y, W - M, y, '0.78 0.82 0.86', 0.9); y -= 16;
  };
  const row = (label, value, x = M, width = 250) => {
    text(label, x, 7.5, 'F2', '0.43 0.47 0.51');
    y -= 13; text(value || '—', x, 9, 'F1');
  };
  const wrap = (value, max = 92) => {
    const words = clean(value).split(' '); const out = []; let current = '';
    for (const word of words) { const next = current ? `${current} ${word}` : word; if (next.length > max && current) { out.push(current); current = word; } else current = next; }
    if (current) out.push(current); return out;
  };
  const ensure = (needed = 45) => { if (y < needed) y = 52; };

  // Encabezado
  rect(0, H - 112, W, 112, '0.10 0.15 0.20');
  y = H - 52; text('FICHA DE ENTREGA', M, 19, 'F2', '1 1 1');
  y -= 22; text(f.tipo === 'SERVICE' ? 'SERVICE' : 'REPARACIÓN', M, 9, 'F2', '0.76 0.82 0.88');
  y = H - 52; text(`N° ${f.turno_id ?? '—'}`, W - 112, 9, 'F2', '1 1 1');
  y -= 20; text(`Fecha: ${date(f.fecha)}`, W - 155, 8, 'F1', '0.88 0.91 0.94');
  y = H - 137;

  section('Datos del cliente y vehículo');
  row('CLIENTE', `${f.nombre ?? ''} ${f.apellido ?? ''}`.trim());
  row('TELÉFONO', f.telefono || '—', 315);
  y -= 2; row('VEHÍCULO', f.auto || '—');
  row('TRABAJO SOLICITADO', f.servicio || '—', 315);
  y -= 2; row('FECHA DEL TRABAJO', date(f.fecha));
  row('KILOMETRAJE', f.km != null ? `${Number(f.km).toLocaleString('es-AR')} km` : 'No registrado', 315);

  if (f.tipo === 'SERVICE' && Array.isArray(f.detalle) && f.detalle.length) {
    section('Controles del service');
    const esCubiertas = (d) => /cubiertas/i.test(d.concepto || '') || ['CAMBIO_2', 'CAMBIO_4', 'NO_REVISADO'].includes(d.estado);
    const fila = (d, etiquetas) => {
      ensure(); text(d.concepto || 'Control', M, 8.5); text(etiquetas[d.estado] || d.estado || '—', W - 190, 8.5, 'F2');
      y -= 7; line(M, y, W - M, y, '0.91 0.92 0.93', 0.4); y -= 13;
    };
    for (const d of f.detalle.filter((x) => !esCubiertas(x))) fila(d, { REALIZADO: 'Realizado', REVISADO: 'Revisado', NO_REALIZADO: 'No realizado' });
    // Las cubiertas van debajo de la misma lista, con sus propias respuestas.
    for (const d of f.detalle.filter(esCubiertas)) fila(d, { CAMBIO_2: 'Cambio de 2 cubiertas', CAMBIO_4: 'Cambio de 4 cubiertas', NO_REVISADO: 'No revisado' });
    y -= 2; text('PRÓXIMO SERVICE', M, 7.5, 'F2', '0.43 0.47 0.51');
    y -= 13; text([f.proximo_service_fecha && date(f.proximo_service_fecha), f.proximo_service_km != null && `${Number(f.proximo_service_km).toLocaleString('es-AR')} km`].filter(Boolean).join(' · ') || 'Sin indicar', M, 9);
  }

  section('Trabajos y repuestos');
  rect(M, y - 4, W - 2 * M, 20, '0.92 0.94 0.96');
  text('DESCRIPCIÓN', M + 7, 7.5, 'F2', '0.28 0.32 0.36');
  text('TIPO', 340, 7.5, 'F2', '0.28 0.32 0.36');
  text('CANT.', 420, 7.5, 'F2', '0.28 0.32 0.36');
  text('IMPORTE', 475, 7.5, 'F2', '0.28 0.32 0.36');
  y -= 20;
  for (const item of (f.items || [])) {
    const descLines = wrap(item.descripcion || 'Sin descripción', 48);
    const rowHeight = Math.max(22, descLines.length * 11 + 10); ensure(rowHeight + 30);
    let yy = y - 12;
    descLines.forEach((part) => { text(part, M + 7, 8, 'F1'); y = yy; yy -= 11; });
    y -= 1;
    text(item.clase === 'TRABAJO' ? 'Trabajo' : 'Repuesto', 340, 7.5);
    text(String(item.cantidad ?? 1), 425, 8);
    text(money((Number(item.cantidad) || 0) * (Number(item.centavos) || 0)), 475, 7.5);
    y -= 8; line(M, y, W - M, y, '0.91 0.92 0.93', 0.4); y -= 9;
  }
  if (!(f.items || []).length) { text('Sin importes registrados', M + 7, 8); y -= 22; }
  ensure(90);
  const totalX = 350, totalW = W - M - totalX;
  const totalY = y - 23, totalH = 31;
  const totalSize = 9;
  const totalValue = (f.items || []).length
    ? money(f.total_centavos ?? (f.items || []).reduce((s, i) => s + (Number(i.cantidad) || 0) * (Number(i.centavos) || 0), 0))
    : 'Sin importes';
  const totalLabel = `TOTAL  ${totalValue}`;

  const boldWidths = {
    ' ': 278, '.': 278, ',': 278, '-': 333, ':': 333, '$': 556, '€': 556,
    '0': 556, '1': 556, '2': 556, '3': 556, '4': 556, '5': 556, '6': 556, '7': 556, '8': 556, '9': 556,
    'A': 722, 'B': 722, 'C': 722, 'D': 722, 'E': 667, 'F': 611, 'G': 778, 'H': 722, 'I': 278, 'J': 556,
    'K': 722, 'L': 611, 'M': 833, 'N': 722, 'O': 778, 'P': 667, 'Q': 778, 'R': 722, 'S': 667, 'T': 611,
    'U': 722, 'V': 667, 'W': 944, 'X': 667, 'Y': 667, 'Z': 611
  };
  const visibleLabel = clean(totalLabel).replace(/\u00a0/g, ' ');
  const textWidth = Array.from(visibleLabel).reduce(
    (acc, ch) => acc + ((boldWidths[ch] ?? 600) / 1000) * totalSize,
    0
  );

  rect(totalX, totalY, totalW, totalH, '0.10 0.15 0.20');
  const prevY = y;
  y = totalY + totalH / 2 - totalSize * 0.35;
  text(totalLabel, totalX + (totalW - textWidth) / 2, totalSize, 'F2', '1 1 1');
  y = prevY - 48;

  section('Observaciones');
  const observaciones = clean(f.observaciones) || 'Sin observaciones';
  for (const part of wrap(observaciones, 95)) { ensure(); text(part, M, 8.5); y -= 13; }

  const stream = cmds.join('\n');
  const objects = [];
  const add = (s) => { objects.push(s); return objects.length; };
  const catalog = add(''); const pages = add('');
  const font1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  const font2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  const page = add(`<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << /F1 ${font1} 0 R /F2 ${font2} 0 R >> >> /Contents ${content} 0 R >>`);
  objects[catalog - 1] = `<< /Type /Catalog /Pages ${pages} 0 R >>`;
  objects[pages - 1] = `<< /Type /Pages /Kids [${page} 0 R] /Count 1 >>`;
  let pdf = '%PDF-1.4\n%âãÏÓ\n'; const offsets = [0];
  objects.forEach((obj, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`; });
  const xref = pdf.length; pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((off) => { pdf += `${String(off).padStart(10, '0')} 00000 n \n`; });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 255;
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = `ficha-${f.turno_id ?? 'entrega'}-${f.fecha || 'taller'}.pdf`;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
}