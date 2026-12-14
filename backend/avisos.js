const { telefono } = require('./validar');
const zona = 'America/Argentina/Buenos_Aires';
const ahoraLocal = "(now() AT TIME ZONE '" + zona + "')";
const pendiente = "estado='PENDIENTE' AND NOT recordatorio_enviado AND fecha=" +
  ahoraLocal + "::date+1 AND " + ahoraLocal + "::time >= hora";

async function confirmarMeta(res) {
  const datos=await res.json();
  if (!res.ok || datos.error) {
    const e=datos.error || {};
    throw Object.assign(Error('Meta rechazó la solicitud ('+(e.code || res.status)+'). '+(e.error_data?.details || e.message || 'Revisá la configuración.')),{codigoMeta:e.code});
  }
  return datos;
}
async function probarWhatsApp(env,to,solicitar=fetch) {
  const res=await solicitar('https://graph.facebook.com/'+env.WA_GRAPH_VERSION+'/'+env.WA_PHONE_ID+'/messages',{
    method:'POST',signal:AbortSignal.timeout(15000),
    headers:{Authorization:'Bearer '+env.WA_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify({messaging_product:'whatsapp',to,type:'template',template:{name:'hello_world',language:{code:'en_US'}}})
  });
  const id=(await confirmarMeta(res)).messages?.[0]?.id;
  if(!id)throw Error('Meta no confirmó el mensaje de prueba.');
  return id;
}
function configurarWhatsApp(env, solicitar = fetch, destinoExacto) {
  for (const campo of ['WA_GRAPH_VERSION','WA_PHONE_ID','WA_TOKEN','WA_TEMPLATE_PDF','WA_TEMPLATE_RECORDATORIO']) {
    if (!env[campo]) throw new Error('Falta configurar ' + campo);
  }
  if(!/^v\d{1,3}\.\d+$/.test(env.WA_GRAPH_VERSION) || !/^\d{5,30}$/.test(env.WA_PHONE_ID))
    throw Error('Revisá WA_GRAPH_VERSION y WA_PHONE_ID.');
  return async (tipo, numero, valores, adjunto) => {
    const to = destinoExacto || telefono(numero);
    if (!to) throw new Error('Teléfono inválido');
    const base='https://graph.facebook.com/'+env.WA_GRAPH_VERSION+'/'+env.WA_PHONE_ID;
    const components=[];
    if(adjunto){
      const form=new FormData();
      form.set('messaging_product','whatsapp');
      form.set('file',new Blob([adjunto.pdf],{type:'application/pdf'}),adjunto.nombre);
      const upload=await solicitar(base+'/media',{method:'POST',headers:{Authorization:'Bearer '+env.WA_TOKEN},body:form,signal:AbortSignal.timeout(30000)});
      const mediaId=(await confirmarMeta(upload)).id;
      if(!mediaId) throw Error('WhatsApp no aceptó el PDF (HTTP '+upload.status+')');
      components.push({type:'header',parameters:[{type:'document',document:{id:mediaId,filename:adjunto.nombre}}]});
    }
    components.push({type:'body',parameters:valores.map(v=>({type:'text',text:String(v).replace(/\s+/g,' ').trim()}))});
    const respuesta = await solicitar(base+'/messages', {
      method:'POST', signal:AbortSignal.timeout(15000),
      headers:{Authorization:'Bearer ' + env.WA_TOKEN, 'Content-Type':'application/json'},
      body:JSON.stringify({messaging_product:'whatsapp', to, type:'template', template:{
        name: adjunto ? env.WA_TEMPLATE_PDF : tipo==='listo' ? env.WA_TEMPLATE_LISTO : env.WA_TEMPLATE_RECORDATORIO,
        language:{code:env.WA_LANG || 'es_AR'}, components
      }})
    });
    const id=(await confirmarMeta(respuesta)).messages?.[0]?.id;
    if (!id) throw Error('WhatsApp no confirmó el aviso.');
    return id;
  };
}

async function procesarAvisos(pool, enviar) {
  const tareas = await pool.query("SELECT turno_id AS id, 'listo' AS tipo FROM avisos_listos UNION ALL SELECT id,'recordatorio' FROM turnos WHERE " + pendiente);
  for (const {id,tipo} of tareas.rows) {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      const listo = tipo==='listo';
      const sql = listo ? 'SELECT telefono,variables,pdf FROM avisos_listos WHERE turno_id=$1' :
        "SELECT telefono,nombre,to_char(fecha,'DD/MM/YYYY') AS fecha,to_char(hora,'HH24:MI') AS hora FROM turnos WHERE id=$1 AND " + pendiente;
      const aviso = (await c.query(sql + ' FOR UPDATE SKIP LOCKED',[id])).rows[0];
      if (aviso) {
        const variables = listo ? aviso.variables : [aviso.nombre,process.env.TALLER_NOMBRE || 'Taller',aviso.fecha,aviso.hora];
        const mensajeId=await enviar(tipo,aviso.telefono,variables,aviso.pdf ? {pdf:aviso.pdf,nombre:'ficha-'+id+'.pdf'} : null);
        if(listo && mensajeId) await c.query('UPDATE fichas SET wa_mensaje_id=$2 WHERE turno_id=$1',[id,mensajeId]);
        await c.query(listo ? 'DELETE FROM avisos_listos WHERE turno_id=$1' : 'UPDATE turnos SET recordatorio_enviado=true WHERE id=$1',[id]);
      }
      await c.query('COMMIT');
    } catch (error) {
      await c.query('ROLLBACK');
      console.error('Aviso pendiente de reintento',tipo,id,error.message);
    } finally { c.release(); }
  }
}
function iniciarProcesador(pool,enviar,activo,intervalo){
  let ejecutando=false, solicitado=false, temporizador;
  async function ejecutar(){
    solicitado=true;
    if(ejecutando)return;
    clearTimeout(temporizador);
    ejecutando=true;
    try{
      while(solicitado){
        solicitado=false;
        if(activo())await procesarAvisos(pool,enviar);
      }
    }catch(error){
      console.error('Error al procesar avisos:',error.message);
    }finally{
      ejecutando=false;
      temporizador=setTimeout(ejecutar,intervalo);
    }
  }
  void ejecutar();
  return ejecutar;
}
module.exports={procesarAvisos,configurarWhatsApp,probarWhatsApp,iniciarProcesador};
