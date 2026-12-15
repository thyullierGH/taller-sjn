const {randomBytes} = require('node:crypto');

const zona = 'America/Argentina/Buenos_Aires';
const fechaICS = fecha => fecha.toISOString().replace(/[-:]|\.\d{3}/g, '');

function instalarAgenda(app, pool) {
  app.post('/api/agenda/enlace', async (_req, res) => {
    const {rows:[agenda]} = await pool.query(`
      INSERT INTO agenda_suscripcion (id, token) VALUES (1, $1)
      ON CONFLICT (id) DO UPDATE SET token=agenda_suscripcion.token RETURNING token
    `, [randomBytes(32).toString('hex')]);
    res.set('Cache-Control','no-store').json({ruta:'/agenda/'+agenda.token+'.ics'});
  });

  app.get('/agenda/:archivo', async (req, res) => {
    const coincidencia = /^([a-f0-9]{64})\.ics$/.exec(req.params.archivo);
    if (!coincidencia) return res.sendStatus(404);
    const permiso = await pool.query('SELECT 1 FROM agenda_suscripcion WHERE id=1 AND token=$1', [coincidencia[1]]);
    if (!permiso.rows.length) return res.sendStatus(404);

    const {rows} = await pool.query(`
      SELECT id, creado_en, (fecha + hora) AT TIME ZONE '${zona}' AS inicio,
        (fecha + hora + duracion_minutos * interval '1 minute') AT TIME ZONE '${zona}' AS fin
      FROM turnos
      WHERE estado='PENDIENTE' AND fecha >= (now() AT TIME ZONE '${zona}')::date
      ORDER BY fecha, hora, id
    `);
    const lineas = [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SJN//Turnos//ES',
      'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Turnos del taller',
    ];
    for (const turno of rows) {
      const creado = fechaICS(turno.creado_en);
      lineas.push('BEGIN:VEVENT', 'UID:turno-'+turno.id+'-'+creado+'@sjn-taller',
        'DTSTAMP:'+creado, 'DTSTART:'+fechaICS(turno.inicio), 'DTEND:'+fechaICS(turno.fin),
        'SUMMARY:Turno del taller', 'END:VEVENT');
    }
    res.set({
      'Content-Type':'text/calendar; charset=utf-8',
      'Cache-Control':'private, no-cache',
      'X-Robots-Tag':'noindex, nofollow',
    }).send([...lineas,'END:VCALENDAR',''].join('\r\n'));
  });
}

module.exports = {instalarAgenda};
