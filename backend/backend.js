const express = require('express');
const {Pool} = require('pg');
const {readFile} = require('node:fs/promises');
const path = require('node:path');
const {configurarWhatsApp,iniciarProcesador} = require('./avisos');

const {configurarGoogle,iniciarGoogle} = require('./google-calendar');

function crearApp(pool,{demo=false,destinatarioPrueba,procesarAlEntregar,protegerGestion=false,origenPublico,whatsappActivo=false,googleActivo=false}={}) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req,res,next)=>{
    res.set({
      'X-Content-Type-Options':'nosniff',
      'Referrer-Policy':'no-referrer',
      'X-Frame-Options':'DENY',
      'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    });
    next();
  });
  if(origenPublico) app.use('/api',(req,res,next)=>{
    res.set('Cache-Control','no-store');
    if(!['GET','HEAD','OPTIONS'].includes(req.method) &&
       (req.get('origin')!==origenPublico || req.get('sec-fetch-site')==='cross-site'))
      return res.status(403).json({error:'Origen de solicitud no autorizado.'});
    next();
  });
  app.use(express.json({limit:'128kb'}));
  app.use('/gestion',express.static(path.join(__dirname,'..','frontend','dist')));
  app.get('/',(req,res)=>res.redirect('/gestion/'+(Object.hasOwn(req.query,'whatsapp')?'?whatsapp':'')));
  if(protegerGestion){
    const {router,exigirSesion}=require('./auth').autenticacion(pool,{cookieSegura:Boolean(origenPublico)});
    app.use('/api/auth',router);
    app.use(['/api/turnos','/api/fichas','/api/whatsapp-prueba'],exigirSesion);
  }
  app.get('/api/modo',(_req,res)=>res.json({demo,whatsappActivo,destinatarioPrueba:demo ? destinatarioPrueba : undefined}));
  app.use('/api/turnos',require('./turnos')(pool,procesarAlEntregar,googleActivo));
  app.use('/api/fichas',require('./fichas')(pool));
  app.get('/api/health',async (_req,res) => {
    await pool.query('SELECT 1');
    res.json({ok:true});
  });
  app.use((err,_req,res,_next) => {
    console.error(err.message);
    res.status(err.status || 500).json({error:err.status === 400 ? 'JSON inválido' : 'Error al procesar la solicitud'});
  });
  return app;
}

async function iniciar() {
  if (!process.env.DATABASE_URL) throw new Error('Configurá DATABASE_URL en .env');
  const origenPublico=process.env.APP_ORIGIN;
  if(process.env.NODE_ENV==='production' && (!origenPublico || !/^https:\/\/[^/]+$/.test(origenPublico) || new URL(origenPublico).origin!==origenPublico))
    throw Error('Configurá APP_ORIGIN con el origen HTTPS público, sin barra final.');
  const enviar = process.env.WA_DRY_RUN==='false' ? configurarWhatsApp(process.env) : null;
  const pool = new Pool({connectionString:process.env.DATABASE_URL,max:5,connectionTimeoutMillis:5000});
  pool.on('error',()=>console.error('Se interrumpió una conexión inactiva a PostgreSQL.'));
  await pool.query(await readFile(path.join(__dirname,'..','base-de-datos','schema.sql'),'utf8'));
  let google;
  try { google = configurarGoogle(process.env); }
  catch { console.error('Revisá el JSON de la cuenta de servicio de Google Calendar.'); }
  if (google) iniciarGoogle(pool,google);
  const puerto = Number(process.env.PORT || 3000);
  const procesarAlEntregar=enviar ? iniciarProcesador(pool,enviar,()=>true,60000) : undefined;
  const host=process.env.HOST || '127.0.0.1';
  crearApp(pool,{procesarAlEntregar,protegerGestion:true,origenPublico,whatsappActivo:Boolean(enviar),googleActivo:Boolean(google)}).listen(puerto,host,() => console.log('API del taller escuchando en puerto '+puerto));
  if(!enviar)console.log('WhatsApp en pausa. Los avisos de entrega quedan en cola.');
}
if (require.main===module) iniciar().catch(err => {console.error(err.message); process.exit(1);});
module.exports={crearApp};
