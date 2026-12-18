const express = require('express');
module.exports = function rutas(pool,procesarAlEntregar) {
const router = express.Router();

 
const MAX_HISTORIAL = 70;
require('./validar').instalar(router);
 
// ---------- CALENDARIO ----------
// GET /api/turnos/calendario?mes=2026-12
router.get('/calendario', async (req, res) => {
  try {
    const { mes } = req.query; // formato YYYY-MM
    if (!/^\d{4}-\d{2}$/.test(mes || '')) {
      return res.status(400).json({ error: 'Parametro mes invalido (YYYY-MM)' });
    }
    const { rows } = await pool.query(
      `SELECT TO_CHAR(fecha,'YYYY-MM-DD') AS fecha, COUNT(*)::int AS cantidad
         FROM turnos
        WHERE estado = 'PENDIENTE'
          AND TO_CHAR(fecha,'YYYY-MM') = $1
        GROUP BY fecha
        ORDER BY fecha`,
      [mes]
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error al obtener calendario' });
  }
});
 
// ---------- TURNOS DE UN DIA (tarjetas) ----------
// GET /api/turnos/dia/2026-12-02
router.get('/dia/:fecha', async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, nombre, apellido, telefono, auto,
              TO_CHAR(fecha,'YYYY-MM-DD') AS fecha,
              TO_CHAR(hora,'HH24:MI') AS hora,
              servicio, estado, recordatorio_enviado, duracion_minutos
         FROM turnos
        WHERE fecha = $1 AND estado = 'PENDIENTE'
        ORDER BY hora, id`,
      [req.params.fecha]
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error al obtener turnos del dia' });
  }
});
 
// ---------- AGREGAR TURNO ----------
// POST /api/turnos
// body: { nombre, apellido, telefono, auto, fecha, hora, servicio }
router.post('/', async (req, res) => {
  try {
    const { nombre, apellido, telefono, auto, fecha, hora, servicio } = req.body;
    if (![nombre, apellido, telefono, auto, fecha, hora, servicio].every(Boolean)) {
      return res.status(400).json({ error: 'Faltan datos obligatorios' });
    }
    const { rows } = await pool.query(
      `INSERT INTO turnos (nombre, apellido, telefono, auto, fecha, hora, servicio, duracion_minutos)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING id`,
      [nombre.trim(), apellido.trim(), telefono.trim(), auto.trim(), fecha, hora, servicio.trim(), req.body.duracion_minutos ?? 60]
    );
    res.status(201).json({ id: rows[0].id });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error al crear el turno' });
  }
});
 
// ---------- HISTORIAL (max 70) ----------
// GET /api/turnos/historial/lista?buscar=perez
router.get('/historial/lista', async (req, res) => {
  try {
    const buscar = `%${(req.query.buscar || '').toLowerCase()}%`;
    const { rows } = await pool.query(
      `SELECT id, nombre, apellido, telefono, auto, servicio,
              TO_CHAR(fecha,'YYYY-MM-DD') AS fecha,
              archivado_en
         FROM turnos
        WHERE estado='ENTREGADO'
          AND (LOWER(nombre) LIKE $1 OR LOWER(apellido) LIKE $1 OR LOWER(auto) LIKE $1)
        ORDER BY archivado_en DESC, id DESC
        LIMIT 70`,
      [buscar]
    );
    res.json(rows);
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error al obtener historial' });
  }
});
 
// ---------- EDITAR TURNO ----------
router.put('/:id', async (req, res) => {
  try {
    const { nombre, apellido, telefono, auto, fecha, hora, servicio } = req.body;
    const { rowCount } = await pool.query(
      `UPDATE turnos
          SET nombre=$1, apellido=$2, telefono=$3, auto=$4, fecha=$5, hora=$6, servicio=$7,
              duracion_minutos=COALESCE($9,duracion_minutos),
              recordatorio_enviado = recordatorio_enviado AND fecha = $5 AND hora = $6 AND telefono = $3::varchar AND nombre = $1::varchar
        WHERE id=$8 AND estado='PENDIENTE'`,
      [nombre, apellido, telefono, auto, fecha, hora, servicio, req.params.id, req.body.duracion_minutos ?? null]
    );
    if (!rowCount) return res.status(404).json({ error: 'Turno no encontrado' });
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error al editar el turno' });
  }
});


 // ---------- MARCAR RECORDATORIO ENVIADO ----------
router.patch('/:id/recordatorio', async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      `UPDATE turnos
          SET recordatorio_enviado = TRUE
        WHERE id = $1 AND estado = 'PENDIENTE'`,
      [req.params.id]
    );

    if (!rowCount) {
      return res.status(404).json({
        error: 'Turno no encontrado o ya no está pendiente'
      });
    }

    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({
      error: 'Error al marcar el recordatorio'
    });
  }
});

 
// ---------- CANCELAR TURNO ----------
router.delete('/:id', async (req, res) => {
  try {
    const { rowCount } = await pool.query(
      `UPDATE turnos SET estado='CANCELADO' WHERE id=$1 AND estado='PENDIENTE'`,
      [req.params.id]
    );
    if (!rowCount) return res.status(404).json({ error: 'Turno no encontrado' });
    res.json({ ok: true });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error al cancelar el turno' });
  }
});
 
// ---------- FORMULARIO DE ENTREGA ----------
// GET /api/turnos/:id/entrega
// Devuelve los datos que ya tenia el turno + conceptos y opciones de los select
router.get('/:id/entrega', async (req, res) => {
  try {
    const t = await pool.query(
      `SELECT id, nombre, apellido, telefono, auto, servicio,
              TO_CHAR(fecha,'YYYY-MM-DD') AS fecha, TO_CHAR(hora,'HH24:MI') AS hora
         FROM turnos WHERE id=$1 AND estado='PENDIENTE'`,
      [req.params.id]
    );
    if (!t.rows.length) return res.status(404).json({ error: 'Turno no encontrado' });
 
    const c = await pool.query(`SELECT id, nombre FROM ficha_conceptos ORDER BY orden`);
    // Las cubiertas no se "realizan": se cambian 2, se cambian 4 o no se revisaron.
    const opcionesCubiertas = [
      { valor: 'CAMBIO_2', texto: 'Se cambió 2 cubiertas' },
      { valor: 'CAMBIO_4', texto: 'Se cambió 4 cubiertas' },
      { valor: 'NO_REVISADO', texto: 'No revisado' },
    ];
    const conceptos = c.rows.map(r => /cubiertas/i.test(r.nombre) ? { ...r, opciones: opcionesCubiertas, estado_inicial: 'NO_REVISADO' } : r);
 
    res.json({
      turno: t.rows[0],
      conceptos,
      opciones: [
        { valor: 'REALIZADO', texto: 'Realizado' },
        { valor: 'REVISADO', texto: 'Revisado' },
        { valor: 'NO_REALIZADO', texto: 'No realizado' },
      ],
    });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Error al preparar la entrega' });
  }
});
 
// ---------- ENTREGAR / ARCHIVAR ----------
// POST /api/turnos/:id/entregar
// body: {
//   fecha: "2026-12-02", km: 85000,
//   proximo_service_fecha: "2027-06-02", proximo_service_km: 95000,
//   observaciones: "",
//   detalle: [ { concepto_id: 1, estado: "REALIZADO" }, ... ]
// }
router.post('/:id/entregar', async (req, res) => {
  const client = await pool.connect();
  try {
    const { fecha, km, proximo_service_fecha, proximo_service_km, observaciones, detalle=[], tipo='SERVICE', items=[] } = req.body;
 
    await client.query('BEGIN');
 
    await client.query('SELECT pg_advisory_xact_lock(727001)');
    const t = await client.query(
      `SELECT id, nombre, apellido, telefono, auto
         FROM turnos WHERE id=$1 AND estado='PENDIENTE' FOR UPDATE`,
      [req.params.id]
    );
    if (!t.rows.length) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Turno no encontrado o ya entregado' });
    }
    const turno = t.rows[0];
 
    const catalogo = tipo==='SERVICE' ? (await client.query('SELECT id,nombre FROM ficha_conceptos ORDER BY orden')).rows : [];
    const estados = new Map(detalle.map(d => [d.concepto_id, d.estado]));
    if (detalle.length !== catalogo.length || catalogo.some(c => !estados.has(c.id))) {
      await client.query('ROLLBACK');
      return res.status(400).json({error:'Completá cada concepto una sola vez'});
    }
    const f = await client.query(
      `INSERT INTO fichas (turno_id, fecha, km, proximo_service_fecha, proximo_service_km, observaciones,tipo,items)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [turno.id, fecha, km, proximo_service_fecha || null, proximo_service_km ?? null, observaciones || null,tipo,JSON.stringify(items)]
    );
    const fichaId = f.rows[0].id;
 
    for (const d of detalle) {
      await client.query(
        `INSERT INTO ficha_detalle (ficha_id, concepto_id, estado) VALUES ($1,$2,$3)`,
        [fichaId, d.concepto_id, d.estado]
      );
    }
 
    // Archiva el turno en el historial
    await client.query(
      `UPDATE turnos SET estado='ENTREGADO', archivado_en=clock_timestamp() WHERE id=$1`,
      [turno.id]
    );
 
    // Mantiene solo los ultimos 70 turnos en el historial (fichas en cascada)
    await client.query(
      `DELETE FROM turnos
        WHERE id IN (
          SELECT id FROM turnos
           WHERE estado='ENTREGADO'
           ORDER BY archivado_en DESC, id DESC
           OFFSET $1
        )`,
      [MAX_HISTORIAL]
    );
 
    const {obtenerFicha,generarPDF}=require('./comprobante');
    const pdf=await generarPDF(await obtenerFicha(client,turno.id));
    const variables=[turno.nombre,turno.auto,process.env.TALLER_NOMBRE || 'Taller'];
    await client.query('INSERT INTO avisos_listos(turno_id,telefono,variables,pdf) VALUES ($1,$2,$3,$4)',
      [turno.id,turno.telefono,JSON.stringify(variables),pdf]);
    await client.query('COMMIT');
    if(procesarAlEntregar)res.once('finish',procesarAlEntregar);
 
    res.status(201).json({ ok: true, ficha_id: fichaId, aviso: 'EN_COLA', mensaje_enviado: false });
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    console.error(e);
    res.status(500).json({ error: 'Error al entregar el turno' });
  } finally {
    client.release();
  }
});
 
return router;
};
