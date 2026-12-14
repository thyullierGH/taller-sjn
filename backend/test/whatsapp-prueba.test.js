const test=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const {whatsappPrueba}=require('../whatsapp-prueba');

test('Activación real de prueba: rechazo, aceptación y PDF restringido al destinatario',async()=>{
  const peticiones=[];
  let autorizado=false;
  const destino='5491100000000';
  const solicitar=async(url,op)=>{
    if(!autorizado)return {ok:false,status:401,json:async()=>({error:{code:190,message:'Token vencido'}})};
    if(url.endsWith('/messages') && JSON.parse(op.body).to===destino)
      return {ok:false,status:400,json:async()=>({error:{code:131030}})};
    if(url.endsWith('/media')){
      assert.equal(op.body.get('file').type,'application/pdf');
      return {ok:true,json:async()=>({id:'media'})};
    }
    peticiones.push(JSON.parse(op.body));
    return {ok:true,json:async()=>({messages:[{id:'aceptado'}]})};
  };
  const app=express();app.use(express.json());
  let guardada;
  const wa=whatsappPrueba({},destino,{},solicitar,{guardarConexion:async config=>{guardada=config;}});
  app.use(wa.router);
  const servidor=app.listen(0,'127.0.0.1');await new Promise(r=>servidor.once('listening',r));
  const origen='http://127.0.0.1:'+servidor.address().port;
  const activar=(origin,cambios={})=>fetch(origen+'/conectar',{method:'POST',headers:{origin,'Content-Type':'application/json'},
    body:JSON.stringify({phoneId:'123456',version:'v24.0',token:'prueba',pdf:'ficha',recordatorio:'recordatorio',idioma:'es_AR',...cambios})});
  try{
    assert.equal((await activar('http://otro.test')).status,403);
    const invalido=await activar(origen,{phoneId:'+54 9',version:'texto',pdf:'mi plantilla'});
    assert.equal(invalido.status,400);
    assert.deepEqual(Object.keys((await invalido.json()).errores),['phoneId','version','pdf']);
    assert.equal((await activar(origen)).status,502);assert.equal(wa.activo(),false);
    autorizado=true;
    assert.equal((await activar(origen,{para:'5491199999999'})).status,400);
    const rechazado=await activar(origen);
    assert.equal(rechazado.status,422);assert.match((await rechazado.json()).error,/131030/);
    const exacto='541100000000';
    assert.equal((await activar(origen,{para:exacto,phoneId:' https://graph.facebook.com/v24.0/123456/messages ',version:'',idioma:'es-ar',token:'Bearer prueba'})).status,200);
    const restaurada=whatsappPrueba({},destino,{},solicitar,{guardada});
    assert.equal(restaurada.activo(),true);
    assert.equal(await restaurada.enviar('listo','5491199999999',['Ana','Auto','Taller'],{nombre:'ficha.pdf',pdf:Buffer.from('%PDF-')}),'aceptado');
    assert.deepEqual(peticiones.map(p=>p.to),[exacto,exacto]);
    assert.equal(peticiones[0].template.name,'hello_world');
    assert.equal(peticiones[1].template.components[0].parameters[0].document.id,'media');
  }finally{await new Promise(r=>servidor.close(r));}
});
