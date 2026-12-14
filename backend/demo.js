const { PGlite } = require('@electric-sql/pglite');
const { readFile, writeFile, rename } = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const path = require('node:path');
const { crearApp } = require('./backend');
const { iniciarProcesador } = require('./avisos');

// PGlite usa una conexión. Cada transacción conserva su turno hasta release().
function adaptar(db) {
  let cola = Promise.resolve();
  async function connect() {
    const anterior = cola;
    let release;
    cola = new Promise(resolve => { release = resolve; });
    await anterior;
    return {release, async query(sql,args) {
      const r = await db.query(sql,args);
      return {...r,rowCount:r.affectedRows};
    }};
  }
  return {connect, async query(sql,args) {
    const c=await connect();
    try { return await c.query(sql,args); } finally { c.release(); }
  }};
}

async function iniciar() {
  const archivoEnv=path.join(__dirname,'.env');
  if(require('node:fs').existsSync(archivoEnv)) process.loadEnvFile(archivoEnv);
  const destino=process.env.WA_DEMO_DESTINO;
  const destinatarioPrueba=destino && require('./validar').telefono(destino);
  if(destino && !destinatarioPrueba) throw Error('Revisá WA_DEMO_DESTINO');
  const aislada=process.env.TALLER_BASE_TEMPORAL==='true';
  const pausarWhatsApp=aislada || process.env.TALLER_PAUSAR_WHATSAPP==='true';
  const carpetaBase=path.join(__dirname,'..','base-de-datos');
  const db = aislada ? new PGlite() : new PGlite(path.join(carpetaBase,'.taller-demo'));
  await db.exec(await readFile(path.join(carpetaBase,'schema.sql'),'utf8'));
  await db.exec(await readFile(path.join(carpetaBase,'demo.sql'),'utf8'));
  const pool = adaptar(db);
  const archivoWhatsApp=path.join(__dirname,'.whatsapp-local.json');
  let guardada;
  try { if(!pausarWhatsApp)guardada=JSON.parse(await readFile(archivoWhatsApp,'utf8')); }
  catch(error){if(error.code!=='ENOENT')console.error('No se pudo leer la conexión guardada de WhatsApp.');}
  async function guardarConexion(config){
    const temporal=archivoWhatsApp+'.'+randomUUID()+'.tmp';
    await writeFile(temporal,JSON.stringify(config),{mode:0o600,flag:'wx'});
    await rename(temporal,archivoWhatsApp);
  }
  const configuracion=pausarWhatsApp ? {...process.env,WA_DRY_RUN:'true'} : process.env;
  const whatsapp=require('./whatsapp-prueba').whatsappPrueba(pool,destinatarioPrueba,configuracion,fetch,{
    guardada,guardarConexion:aislada?undefined:guardarConexion
  });
  const procesarAlEntregar=iniciarProcesador(pool,whatsapp.enviar,whatsapp.activo,30000);
  const app = crearApp(pool,{demo:true,destinatarioPrueba,procesarAlEntregar,protegerGestion:true});
  app.use('/api/whatsapp-prueba',whatsapp.router);
  const server=app.listen(Number(process.env.PORT || 3000),'127.0.0.1',() => {
    console.log('Taller de prueba en http://127.0.0.1:'+server.address().port);
  });
}
iniciar().catch(err=>{console.error(err.message);process.exit(1);});
