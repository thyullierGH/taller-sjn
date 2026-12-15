const {test} = require('node:test');
const assert = require('node:assert/strict');
const {generateKeyPairSync} = require('node:crypto');
const {configurarGoogle} = require('../google-calendar');

test('Google Calendar crea, mueve y cancela el mismo evento', async () => {
  const {privateKey} = generateKeyPairSync('rsa', {modulusLength:2048});
  const llamadas = [];
  const sincronizar = configurarGoogle({
    GOOGLE_CALENDAR_ID:'taller@example.test',
    GOOGLE_SERVICE_ACCOUNT_JSON:JSON.stringify({
      client_email:'servicio@example.test',
      private_key:privateKey.export({type:'pkcs8',format:'pem'}),
    }),
  }, async (url, opciones) => {
    llamadas.push({url, ...opciones});
    if (llamadas.length === 1) return Response.json({access_token:'simulado', expires_in:3600});
    return new Response(null, {status:llamadas.length === 2 ? 404 : 204});
  });
  const turno = {
    id:12, creado_en:new Date('2026-12-01T12:00:00Z'), auto:'Ford', servicio:'Service',
    estado:'PENDIENTE', inicio:new Date('2027-01-05T12:00:00Z'), fin:new Date('2027-01-05T13:00:00Z'),
  };
  await sincronizar(turno);
  await sincronizar({...turno, inicio:new Date('2027-01-07T12:00:00Z'), fin:new Date('2027-01-07T13:00:00Z')});
  await sincronizar({...turno, estado:'CANCELADO'});
  const [,buscar,alta,edicion,baja] = llamadas;
  const evento = JSON.parse(alta.body);
  assert.deepEqual(llamadas.map(llamada => llamada.method), ['POST','PATCH','POST','PATCH','DELETE']);
  assert.equal(buscar.url, alta.url + '/' + evento.id);
  assert.equal(edicion.url, buscar.url);
  assert.equal(baja.url, buscar.url);
  assert.equal(JSON.parse(edicion.body).start.dateTime, '2027-01-07T12:00:00.000Z');
  assert.equal(evento.start.timeZone, 'America/Argentina/Buenos_Aires');
});
