const {test,before,after} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {PGlite} = require('@electric-sql/pglite');
const {crearApp} = require('../backend');
const {procesarAvisos,configurarWhatsApp} = require('../avisos');
let db,pool,server,url,id,detalle;
const turno={nombre:'Ana',apellido:'Prueba',telefono:'011 15-1234-5678',auto:'Fiesta',fecha:'2027-01-10',hora:'09:30',servicio:'Service'};
async function api(ruta,method='GET',body) {
 const r=await fetch(url+'/api/'+ruta,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 return {status:r.status,data:await r.json()};
}
before(async()=>{
 db=new PGlite();
 const schema=readFileSync(require.resolve('../../base-de-datos/schema.sql'),'utf8');
 await db.exec(schema);
 await db.exec(schema);
 const query=async(sql,args)=>{const r=await db.query(sql,args);return {...r,rowCount:r.affectedRows};};
 pool={query,connect:async()=>({query,release(){}})};
 server=crearApp(pool).listen(0,'127.0.0.1');
 await new Promise(resolve=>server.once('listening',resolve));
 url='http://127.0.0.1:'+server.address().port;
});
after(async()=>{if(server) await new Promise(resolve=>server.close(resolve)); if(db) await db.close();});
test('Alta, calendario, tarjetas por hora y formulario con catorce controles',async()=>{
 assert.equal((await api('turnos','POST',{...turno,fecha:'2027-02-30'})).status,400);
 const alta=await api('turnos','POST',turno);
 assert.equal(alta.status,201); id=alta.data.id;
 const otro=(await api('turnos','POST',{...turno,hora:'08:00'})).data.id;
 assert.deepEqual((await api('turnos/calendario?mes=2027-01')).data,[{fecha:turno.fecha,cantidad:2}]);
 assert.deepEqual((await api('turnos/dia/'+turno.fecha)).data.map(t=>t.id),[otro,id]);
 assert.equal((await api('turnos/'+otro,'DELETE')).status,200);
 const form=(await api('turnos/'+id+'/entrega')).data;
 assert.equal(form.turno.telefono,turno.telefono); assert.equal(form.conceptos.length,14);
 assert.equal(form.opciones.length,3);
 detalle=form.conceptos.map((c,i)=>({concepto_id:c.id,estado:form.opciones[i%3].valor}));
});
test('Entrega atómica, ficha completa, reintento del aviso y doble entrega',async()=>{
 const ruta='turnos/'+id+'/entregar', ficha={fecha:turno.fecha,km:0,proximo_service_km:10000,detalle,observaciones:'Control final'};
 assert.equal((await api(ruta,'POST',{...ficha,detalle:detalle.slice(1)})).status,400);
 assert.equal((await api(ruta,'POST',ficha)).status,201);
 assert.equal((await api(ruta,'POST',ficha)).status,404);
 assert.equal((await api('turnos/dia/'+turno.fecha)).data.length,0);
 const guardada=(await api('fichas/turno/'+id)).data;
 assert.deepEqual(guardada.detalle.map(d=>d.estado),detalle.map(d=>d.estado)); assert.equal(guardada.km,0);
 assert.equal((await api('turnos/historial/lista?buscar=Fiesta')).data[0].id,id);
 await procesarAvisos(pool,async()=>{throw new Error('Fallo simulado');});
 const mensajes=[];
 const enviar=configurarWhatsApp({WA_GRAPH_VERSION:'v25.0',WA_PHONE_ID:'123456',WA_TOKEN:'test',WA_TEMPLATE_PDF:'retiro_pdf',WA_TEMPLATE_LISTO:'listo',WA_TEMPLATE_RECORDATORIO:'turno'},async(_url,opts)=>{
   if(_url.endsWith('/media')){
     const file=opts.body.get('file'); assert.equal(file.type,'application/pdf');
     assert.equal(Buffer.from(await file.arrayBuffer()).toString('ascii',0,5),'%PDF-');
     return {ok:true,json:async()=>({id:'media-de-prueba'})};
   }
   mensajes.push(JSON.parse(opts.body));return {ok:true,json:async()=>({messages:[{id:'simulado'}]})};
 });
 await procesarAvisos(pool,enviar); await procesarAvisos(pool,enviar);
 assert.equal(mensajes.length,1); assert.equal(mensajes[0].to,'5491112345678');
 assert.equal(mensajes[0].template.name,'retiro_pdf');
 assert.equal(mensajes[0].template.components[0].parameters[0].document.id,'media-de-prueba');
 assert.deepEqual(mensajes[0].template.components[1].parameters.map(p=>p.text),[turno.nombre,turno.auto,process.env.TALLER_NOMBRE || 'Taller']);
});
test('Recordatorio en hora argentina, sin repetir ni incluir cancelados',async()=>{
 // Reloj fijo para probar el umbral y el cruce de mes en las consultas reales.
 const datos=await api('turnos','POST',{...turno,fecha:'2027-02-01'});
 const cancelado=await api('turnos','POST',{...turno,fecha:'2027-02-01'});
 await api('turnos/'+cancelado.data.id,'DELETE');
 const mensajes=[];
 async function ciclo(instante){
   const query=(sql,args)=>pool.query(sql.replaceAll('now()', "TIMESTAMPTZ '"+instante+"'"),args);
   await procesarAvisos({query,connect:async()=>({query,release(){}})},async(...args)=>mensajes.push(args));
 }
 await ciclo('2027-01-31 12:29+00'); assert.equal(mensajes.length,0);
 await ciclo('2027-01-31 12:30+00'); await ciclo('2027-01-31 18:00+00');
 assert.equal(mensajes.length,1);assert.equal(mensajes[0][0],'recordatorio');assert.equal(mensajes[0][2][2],'01/02/2027');
 assert.equal((await api('turnos/'+datos.data.id,'PUT',{...turno,hora:'13:00'})).status,200);
});
test('Con 71 entregas se conservan 70 fichas y se elimina el detalle más antiguo',async()=>{
 for(let i=0;i<70;i++){
  const nuevo=(await api('turnos','POST',turno)).data.id;
  assert.equal((await api('turnos/'+nuevo+'/entregar','POST',{fecha:turno.fecha,km:i,detalle})).status,201);
 }
 assert.equal((await api('fichas/turno/'+id)).status,404);
 assert.equal((await api('turnos/historial/lista')).data.length,70);
 assert.deepEqual((await db.query("SELECT (SELECT count(*)::int FROM fichas) AS fichas,(SELECT count(*)::int FROM ficha_detalle) AS detalles,(SELECT count(*)::int FROM turnos WHERE estado='ENTREGADO') AS entregados")).rows[0],{fichas:70,detalles:980,entregados:70});
});
test('Reparación sin checklist ni odómetro, costos exactos, PDF y validación',async()=>{
 const nuevo=(await api('turnos','POST',turno)).data.id;
 const ruta='turnos/'+nuevo+'/entregar';
 const b={fecha:turno.fecha,tipo:'REPARACION',items:[
   {clase:'REPUESTO',descripcion:'Pastilla de freno',cantidad:2,centavos:324099},
   {clase:'TRABAJO',descripcion:'Reemplazo y prueba',cantidad:1,centavos:1500000}]};
 for(const mal of [{items:[]},{items:[{...b.items[0],centavos:-1}]},{detalle}]){
   assert.equal((await api(ruta,'POST',{...b,...mal})).status,400);
 }
 assert.equal((await api(ruta,'POST',b)).status,201);
 const f=(await api('fichas/turno/'+nuevo)).data;
 assert.equal(f.tipo,b.tipo);assert.equal(f.km,null);assert.deepEqual(f.detalle,[]);assert.deepEqual(f.items,b.items);
 assert.equal(f.total_centavos,2148198);
 const r=await fetch(url+'/api/fichas/turno/'+nuevo+'/pdf');
 assert.equal(r.headers.get('content-type'),'application/pdf');
 assert.equal(Buffer.from(await r.arrayBuffer()).toString('ascii',0,5),'%PDF-');
});
test('Eliminar del historial borra ficha, controles y cola sin borrar turnos pendientes',async()=>{
 const entregado=(await api('turnos','POST',turno)).data.id;
 const pendiente=(await api('turnos','POST',turno)).data.id;
 assert.equal((await api('turnos/'+entregado+'/entregar','POST',{fecha:turno.fecha,km:100,detalle})).status,201);
 const ficha=(await api('fichas/turno/'+entregado)).data;
 assert.equal((await api('fichas/turno/'+pendiente,'DELETE')).status,404);
 assert.equal((await api('turnos/'+pendiente+'/entrega')).status,200);
 assert.equal((await api('fichas/turno/'+entregado,'DELETE')).status,200);
 assert.equal((await api('fichas/turno/'+entregado)).status,404);
 assert.equal((await api('fichas/turno/'+entregado+'/pdf')).status,404);
 assert.equal((await api('fichas/turno/'+entregado,'DELETE')).status,404);
 assert.equal((await db.query('SELECT 1 FROM avisos_listos WHERE turno_id=$1',[entregado])).rows.length,0);
 assert.equal((await db.query('SELECT 1 FROM ficha_detalle WHERE ficha_id=$1',[ficha.id])).rows.length,0);
});
