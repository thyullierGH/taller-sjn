const {createSign, createHash} = require('node:crypto');

const endpointToken = 'https://oauth2.googleapis.com/token';
const zona = 'America/Argentina/Buenos_Aires';

function configurarGoogle(env, solicitarHttp = fetch) {
  if (!env.GOOGLE_CALENDAR_ID || !env.GOOGLE_SERVICE_ACCOUNT_JSON) return null;
  const cuenta = JSON.parse(env.GOOGLE_SERVICE_ACCOUNT_JSON);
  const eventos = 'https://www.googleapis.com/calendar/v3/calendars/' +
    encodeURIComponent(env.GOOGLE_CALENDAR_ID) + '/events';
  let token;
  let renovarEn = 0;

  async function autorizar() {
    if (Date.now() < renovarEn) return token;
    const ahora = Math.floor(Date.now() / 1000);
    const codificar = valor => Buffer.from(JSON.stringify(valor)).toString('base64url');
    const datos = codificar({alg:'RS256',typ:'JWT'}) + '.' + codificar({
      iss: cuenta.client_email,
      scope: 'https://www.googleapis.com/auth/calendar.events',
      aud: endpointToken, iat: ahora, exp: ahora + 3600,
    });
    const firma = createSign('RSA-SHA256').update(datos).sign(cuenta.private_key, 'base64url');
    const respuesta = await solicitarHttp(endpointToken, {
      method: 'POST',
      body: new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion:datos+'.'+firma}),
      signal: AbortSignal.timeout(8000),
    });
    if (!respuesta.ok) throw Error('Google rechazó la autenticación (' + respuesta.status + ')');
    const sesion = await respuesta.json();
    token = sesion.access_token;
    renovarEn = Date.now() + (sesion.expires_in - 60) * 1000;
    return token;
  }

  async function solicitar(ruta, method, datos) {
    const respuesta = await solicitarHttp(eventos + ruta, {
      method,
      headers: {Authorization:'Bearer '+await autorizar(), 'Content-Type':'application/json'},
      body: datos && JSON.stringify(datos),
      signal: AbortSignal.timeout(8000),
    });
    if (respuesta.status === 401) renovarEn = 0;
    return respuesta;
  }

  return async function sincronizar(turno) {
    const id = createHash('sha256').update(turno.id + ':' + turno.creado_en.toISOString()).digest('hex');
    const ruta = '/' + id;
    if (turno.estado === 'CANCELADO') {
      const respuesta = await solicitar(ruta, 'DELETE');
      if (respuesta.ok || [404,410].includes(respuesta.status)) return;
      throw Error('Google rechazó la cancelación (' + respuesta.status + ')');
    }
    const evento = {
      summary: turno.auto,
      description: turno.servicio,
      start: {dateTime:turno.inicio.toISOString(), timeZone:zona},
      end: {dateTime:turno.fin.toISOString(), timeZone:zona},
    };
    let respuesta = await solicitar(ruta, 'PATCH', evento);
    if (respuesta.status === 404) respuesta = await solicitar('', 'POST', {...evento,id});
    if (!respuesta.ok) throw Error('Google rechazó el evento (' + respuesta.status + ')');
  };
}

function iniciarGoogle(pool, sincronizar) {
  let ocupado = false;
  const pendientes = "(google_sincronizado = false OR (google_sincronizado IS NULL AND estado = 'PENDIENTE' AND fecha >= (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date))";
  async function procesar() {
    if (ocupado) return;
    ocupado = true;
    try {
      const {rows} = await pool.query(`SELECT id FROM turnos WHERE ${pendientes} ORDER BY google_intento NULLS FIRST, id LIMIT 20`);
      for (const {id} of rows) {
        const cliente = await pool.connect();
        try {
          await cliente.query('BEGIN');
          const {rows:[turno]} = await cliente.query(`SELECT id, creado_en, auto, servicio, estado,
            (fecha + hora) AT TIME ZONE '${zona}' AS inicio,
            (fecha + hora + duracion_minutos * interval '1 minute') AT TIME ZONE '${zona}' AS fin
            FROM turnos WHERE id=$1 AND ${pendientes} FOR UPDATE SKIP LOCKED`, [id]);
          if (turno) {
            try {
              await sincronizar(turno);
              await cliente.query('UPDATE turnos SET google_sincronizado=true WHERE id=$1', [id]);
            } catch (error) {
              console.error('Google Calendar, turno %d: %s', id, error.message);
              await cliente.query('UPDATE turnos SET google_intento=now() WHERE id=$1', [id]);
            }
          }
          await cliente.query('COMMIT');
        } catch (error) {
          await cliente.query('ROLLBACK').catch(() => {});
          throw error;
        } finally {
          cliente.release();
        }
      }
    } catch (error) {
      console.error('Error al procesar Google Calendar:', error.message);
    } finally {
      ocupado = false;
    }
  }
  void procesar();
  const timer = setInterval(procesar, 30000);
  timer.unref();
}

module.exports = {configurarGoogle, iniciarGoogle};
