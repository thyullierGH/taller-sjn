const express=require('express');
const {telefono}=require('./validar');
const {configurarWhatsApp,probarWhatsApp}=require('./avisos');
const {obtenerFicha,generarPDF}=require('./comprobante');

function whatsappPrueba(pool,destino,env=process.env,solicitar=fetch,{guardada,guardarConexion}={}){
  const router=express.Router();
  let enviar=null, ultimoError='';
  const destinoMeta=env.WA_DEMO_TO_META || destino;
  if(env.WA_DEMO_TO_META && (!/^\d{8,15}$/.test(destinoMeta) || telefono('+'+destinoMeta)!==destino))
    throw Error('WA_DEMO_TO_META debe corresponder al número de prueba del taller.');
  let destinoActivo=destinoMeta;
  let configActiva=env, persistente=false;
  if(destino && env.WA_DRY_RUN==='false') enviar=configurarWhatsApp(env,solicitar,destinoMeta);
  if(destino && guardada && telefono('+'+guardada.para)===destino){
    try{
      enviar=configurarWhatsApp(guardada.config,solicitar,guardada.para);
      destinoActivo=guardada.para;configActiva=guardada.config;persistente=true;
    }catch{ultimoError='La conexión guardada está incompleta. Volvé a conectar WhatsApp.';}
  }
  router.use((req,res,next)=>{
    const host=req.get('host') || '';
    res.set('Cache-Control','no-store');
    if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ||
        (req.method==='POST' && (req.get('origin')!=='http://'+host || !req.is('application/json'))))
      return res.sendStatus(403);
    next();
  });
  router.get('/',async(_req,res)=>{
    const {rows}=await pool.query('SELECT count(*)::int AS pendientes FROM avisos_listos');
    res.json({activo:Boolean(enviar),destino:destinoActivo,phoneId:configActiva.WA_PHONE_ID,version:configActiva.WA_GRAPH_VERSION,
      pdf:configActiva.WA_TEMPLATE_PDF,recordatorio:configActiva.WA_TEMPLATE_RECORDATORIO,idioma:configActiva.WA_LANG,
      persistente,ultimoError,pendientes:rows[0].pendientes});
  });
  router.post('/conectar',async(req,res)=>{
    if(!destino)return res.status(409).json({error:'Falta configurar el destinatario de prueba en el taller.'});
    const b={};
    for(const campo of ['phoneId','version','token','idioma','pdf','recordatorio']){
      const valor=req.body?.[campo];
      b[campo]=typeof valor==='string'?valor.trim():'';
    }
    const rutaGraph=/^https:\/\/graph\.facebook\.com\/(v\d{1,3}\.\d+)\/(\d{5,30})\/messages\/?$/i;
    const urlId=rutaGraph.exec(b.phoneId), urlVersion=rutaGraph.exec(b.version);
    b.phoneId=urlId?.[2] || b.phoneId || urlVersion?.[2] || '';
    b.version=urlVersion?.[1] || b.version || urlId?.[1] || '';
    b.version=b.version.replace(/^v?(\d{1,3})(?:\.(\d+))?$/i,(_,n,m)=>'v'+n+'.'+(m||'0'));
    b.token=b.token.replace(/^Bearer\s+/i,'').trim();
    b.idioma=b.idioma.replace(/^([a-z]{2,3})[-_]([a-z]{2})$/i,(_,a,p)=>a.toLowerCase()+'_'+p.toUpperCase());
    const errores={};
    const para=typeof req.body?.para==='string'?req.body.para.trim().replace(/^\+/,'').replace(/[ ()-]/g,''):destinoMeta;
    const varianteArgentina=/^549\d{10}$/.test(destino) && para==='54'+destino.slice(3);
    if(para!==destino && para!==destinoMeta && !varianteArgentina) errores.para='Copiá el valor «to» de Meta correspondiente al celular configurado para esta prueba.';
    if(!/^\d{5,30}$/.test(b.phoneId)) errores.phoneId='ID del número emisor: copiá el identificador numérico «Phone number ID» que muestra Meta.';
    if(!/^v\d{1,3}\.\d+$/.test(b.version)) errores.version='Versión de Graph: copiá la versión del ejemplo de Meta (por ejemplo, v24.0) o la URL de /messages.';
    if(!b.token || /\s/.test(b.token)) errores.token='Token de acceso: pegá el token completo en una sola línea.';
    if(!/^[a-z]{2,3}(_[A-Z]{2})?$/.test(b.idioma)) errores.idioma='Idioma: usá el código de la plantilla, por ejemplo es_AR, es o en_US.';
    for(const [campo,etiqueta] of [['pdf','Plantilla del PDF'],['recordatorio','Plantilla del recordatorio']]){
      if(!/^[a-z0-9_]{1,512}$/.test(b[campo])) errores[campo]=etiqueta+': copiá el nombre de Meta en minúsculas, con números o guiones bajos.';
    }
    if(Object.keys(errores).length)return res.status(400).json({error:Object.values(errores).join(' '),errores});
    const config={WA_TOKEN:b.token.trim(),WA_PHONE_ID:b.phoneId,WA_GRAPH_VERSION:b.version,WA_TEMPLATE_PDF:b.pdf,
      WA_TEMPLATE_RECORDATORIO:b.recordatorio,WA_LANG:b.idioma,WA_TEMPLATE_LISTO:env.WA_TEMPLATE_LISTO};
    try{
      const mensajeId=await probarWhatsApp(config,para,solicitar);
      if(typeof guardarConexion==='function'){
        try{await guardarConexion({config,para});persistente=true;}
        catch{persistente=false;}
      }
      enviar=configurarWhatsApp(config,solicitar,para);destinoActivo=para;configActiva=config;ultimoError='';
      res.json({mensajeId,destino:para,persistente});
    }catch(e){
      if(e.codigoMeta===131030)return res.status(422).json({error:'Meta (131030) rechazó el destinatario '+para+' con el emisor '+b.phoneId+'. Compará ambos valores con el ejemplo que sí te llegó: copiá «to» y la URL de /messages de esa misma prueba.'});
      res.status(502).json({error:e.message});
    }
  });
  router.post('/ficha/:id',async(req,res)=>{
    if(!enviar)return res.status(409).json({error:'Conectá WhatsApp desde la agenda.'});
    if(!/^[1-9]\d*$/.test(req.params.id) || +req.params.id>2147483647)return res.sendStatus(400);
    const f=await obtenerFicha(pool,req.params.id);
    if(!f)return res.status(404).json({error:'Ficha inexistente'});
    await pool.query(`INSERT INTO avisos_listos(turno_id,telefono,variables,pdf)
      SELECT $1,$2,$3,$4 FROM fichas f JOIN turnos t ON t.id=f.turno_id
      WHERE f.turno_id=$1 AND f.wa_mensaje_id IS NULL FOR KEY SHARE OF t
      ON CONFLICT(turno_id) DO NOTHING`,[f.turno_id,destino,JSON.stringify([f.nombre,f.auto,env.TALLER_NOMBRE||'Taller']),await generarPDF(f)]);
    res.json({ok:true});
  });
  return {router,activo:()=>Boolean(enviar),async enviar(tipo,_numero,variables,adjunto){
    if(!enviar || !destino) throw Error('WhatsApp pendiente de conexión');
    try{return await enviar(tipo,destino,variables,adjunto);}
    catch(e){ultimoError=e.message;throw e;}
  }};
}
module.exports={whatsappPrueba};
