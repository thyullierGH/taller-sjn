const PDFDocument = require('pdfkit');
const moneda = cents => new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS'}).format(cents/100);
const total = items => items.reduce((s,i)=>s+i.cantidad*i.centavos,0);
function itemsValidos(items){
  return Array.isArray(items) && items.length<=60 && items.every(i=>i &&
    ['TRABAJO','REPUESTO'].includes(i.clase) && typeof i.descripcion==='string' &&
    i.descripcion.trim().length>0 && i.descripcion.length<=180 &&
    Number.isInteger(i.cantidad) && i.cantidad>=1 && i.cantidad<=999 &&
    Number.isInteger(i.centavos) && i.centavos>=0 && i.centavos<=999999999);
}

async function obtenerFicha(db,id) {
  const {rows}=await db.query(`SELECT f.id, f.turno_id, f.tipo, f.items, f.km, f.fecha::text,
    CASE WHEN f.wa_mensaje_id IS NOT NULL THEN 'Aceptado por Meta'
         WHEN EXISTS(SELECT FROM avisos_listos a WHERE a.turno_id=f.turno_id) THEN 'Pendiente'
         ELSE 'Sin confirmación registrada' END AS estado_whatsapp,
    f.proximo_service_fecha::text,f.proximo_service_km,f.observaciones,t.nombre,t.apellido,t.telefono,t.auto,t.servicio,
    COALESCE((SELECT jsonb_agg(jsonb_build_object('concepto',c.nombre,'estado',d.estado) ORDER BY c.orden)
    FROM ficha_detalle d JOIN ficha_conceptos c ON c.id=d.concepto_id WHERE d.ficha_id=f.id),'[]') AS detalle
    FROM fichas f JOIN turnos t ON t.id=f.turno_id WHERE f.turno_id=$1`,[id]);
  if(rows[0]) rows[0].total_centavos=total(rows[0].items);
  return rows[0];
}

function generar(f,pad) {
  const doc = new PDFDocument({size:'A4', margins:{top:96,bottom:52,left:38,right:38},
    info:{Title:'Orden de '+(f.tipo==='SERVICE'?'service':'reparación')+' Nº '+f.id}});
  const partes = [];
  const pdf = new Promise((resolve,reject)=>{
    doc.on('data',p=>partes.push(p)); doc.on('end',()=>resolve({buffer:Buffer.concat(partes),paginas:pagina})); doc.on('error',reject);
  });
  const x=38, ancho=doc.page.width-2*x, pie=doc.page.height-52;
  const tinta='#17343E', verde='#12695F', linea='#B8C8C9', suave='#EDF3F2', blanco='#FFFFFF';
  const numero=String(f.id).padStart(5,'0'), titulo=f.tipo==='SERVICE'?'Orden de service':'Orden de reparación';
  const fecha=s=>s.split('-').reverse().join('/');
  let y, pagina=0;

  function estilo(tamano=10,negrita=false,color=tinta){
    return doc.font(negrita?'Helvetica-Bold':'Helvetica').fontSize(tamano).fillColor(color);
  }
  function texto(s,xx,yy,w,op={}){
    estilo(op.size,op.bold,op.color).text(String(s),xx,yy,{width:w,align:op.align||'left',lineGap:1});
  }
  function regla(xx,yy,fin){doc.moveTo(xx,yy).lineTo(fin,yy).lineWidth(.6).strokeColor(linea).stroke();}
  function cabecera(){
    pagina++;
    doc.rect(x,33,4,40).fill(verde);
    texto(process.env.TALLER_NOMBRE||'Taller mecánico - SJN Refrigeracion',x+13,34,ancho-160,{size:10,bold:true,color:verde});
    texto(titulo,x+12,48,ancho-145,{size:23,bold:true});
    texto('Nº '+numero,x+ancho-136,36,136,{size:16,bold:true,align:'right'});
    texto(fecha(f.fecha),x+ancho-136,57,136,{size:10,align:'right'});
    regla(x,doc.page.height-38,x+ancho);
    // El pie va dentro del margen de impresión, fuera del flujo del contenido.
    estilo(8,false,'#526C70').text(titulo+'  /  '+numero,x,doc.page.height-30,{lineBreak:false});
    doc.text('Página '+pagina,x+ancho-50,doc.page.height-30,{lineBreak:false});
    y=94;
    doc.x=x; doc.y=y;
  }
  cabecera(); doc.on('pageAdded',cabecera);
  function reservar(alto){if(y+alto>pie) doc.addPage();}
  function seccion(s,altoSiguiente=25){
    reservar(24+altoSiguiente);
    doc.rect(x,y,ancho,21).fill(tinta);
    texto(s.toUpperCase(),x+9,y+6,ancho-18,{size:9,bold:true,color:blanco}); y+=21;
  }
  function altoFila(valores,anchos,size=9,bold=false,pad=9){
    estilo(size,bold);
    return Math.max(...valores.map((v,i)=>doc.heightOfString(String(v),{width:anchos[i]-14,lineGap:1})))+pad;
  }
  function fila(valores,anchos,{fondo=blanco,bold=false,size=9,alineacion=[],pad=9}={}){
    const h=altoFila(valores,anchos,size,bold,pad);
    reservar(h);
    let xx=x;
    valores.forEach((v,i)=>{
      doc.rect(xx,y,anchos[i],h).lineWidth(.5).fillAndStroke(fondo,linea);
      texto(v,xx+7,y+pad/2,anchos[i]-14,{size,bold,align:alineacion[i]});xx+=anchos[i];
    });
    y+=h;
  }
  // pad: alto extra por fila. Las tablas de controles usan filas más bajas para que la ficha entre en una hoja.
  function tabla(t,encabezados,anchos,filas,alineacion=[],pad=9){
    function iniciarTabla(filaInicial){
      seccion(t,altoFila(encabezados,anchos,8,true,pad)+altoFila(filaInicial,anchos,9,false,pad));
      fila(encabezados,anchos,{fondo:suave,bold:true,size:8,alineacion,pad});
    }
    iniciarTabla(filas[0]);
    filas.forEach((r,i)=>{
      if(y+altoFila(r,anchos,9,false,pad)>pie){doc.addPage();iniciarTabla(r);}
      fila(r,anchos,{fondo:i%2?'#F8FAFA':blanco,alineacion,pad});
    });
    y+=pad<9?8:12;
  }
  function bloque(t,s){
    seccion(t);
    texto(s,x+8,y+6,ancho-16);
    y=doc.y+6;regla(x,y,x+ancho);y+=12;
  }

  const datos=[ancho*.56,ancho*.44];
  fila(['CLIENTE','TELÉFONO'],datos,{bold:true,fondo:suave,size:8});
  fila([f.nombre+' '+f.apellido,f.telefono],datos,{size:11});
  fila(['VEHÍCULO','KILOMETRAJE'],datos,{bold:true,fondo:suave,size:8});
  fila([f.auto,f.km==null?'Sin registrar':f.km.toLocaleString('es-AR')+' km'],datos,{size:11});y+=12;
  bloque('Motivo del turno',f.servicio);

  if(f.tipo==='SERVICE' && f.detalle.length){
    const esCubiertas=d=>/cubiertas/i.test(d.concepto)||['CAMBIO_2','CAMBIO_4','NO_REVISADO'].includes(d.estado);
    const comunes=f.detalle.filter(d=>!esCubiertas(d)), cubiertas=f.detalle.filter(esCubiertas);
    const anchos=[ancho-225,71,71,83], alin=['left','center','center','center'];
    if(comunes.length) tabla('Controles del service',['Concepto','Realizado','Revisado','No realizado'],
      anchos,comunes.map(d=>[d.concepto,...['REALIZADO','REVISADO','NO_REALIZADO'].map(e=>e===d.estado?'X':'')]),alin,pad);
    // Las cubiertas van en su propia sección, con sus propias respuestas.
    if(cubiertas.length){
      tabla('Cambio de cubiertas',['Concepto','Se cambió 2 cubiertas','Se cambió 4 cubiertas','No revisado'],
        [ancho-285,95,95,95],cubiertas.map(d=>[d.concepto,...['CAMBIO_2','CAMBIO_4','NO_REVISADO'].map(e=>e===d.estado?'X':'')]),alin,pad);
    }
  }
  if(f.items.length){
    const filas=f.items.map(i=>[i.clase==='TRABAJO'?'Trabajo':'Repuesto',i.descripcion,
      String(i.cantidad),moneda(i.centavos),moneda(i.cantidad*i.centavos)]);
    tabla('Trabajos y repuestos',['Tipo','Descripción','Cant.','Precio unitario','Importe'],
      [57,ancho-285,39,86,103],filas,['left','left','center','right','right']);
    y-=12;fila(['TOTAL EN PESOS',moneda(f.total_centavos)],[ancho-155,155],
      {bold:true,fondo:suave,size:12,alineacion:['left','right']});y+=12;
  } else bloque('Trabajos y repuestos','Sin importes registrados.');
  if(f.observaciones) bloque('Observaciones',f.observaciones);
  if(f.tipo==='SERVICE' && (f.proximo_service_fecha || f.proximo_service_km!=null)){
    seccion('Próximo service');
    fila([f.proximo_service_fecha?'Fecha · '+fecha(f.proximo_service_fecha):'Fecha sin indicar',
      f.proximo_service_km!=null?'Kilometraje · '+f.proximo_service_km.toLocaleString('es-AR')+' km':'Kilometraje sin indicar'],datos);
  }
  doc.end();return pdf;
}
// Prueba filas de más a menos altas y se queda con las más altas que dejan la ficha en una sola hoja.
async function generarPDF(f){
  let r;
  for(const pad of [10,9,8,7,6,5,4]){ r=await generar(f,pad); if(r.paginas<=1) break; }
  return r.buffer;
}
module.exports={obtenerFicha,generarPDF,itemsValidos};
