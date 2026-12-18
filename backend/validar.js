const estados = new Set(['REALIZADO','REVISADO','NO_REALIZADO','CAMBIO_2','CAMBIO_4','NO_REVISADO']);
function fechaValida(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(valor) || valor.startsWith('0000')) return false;
  const fecha = new Date(valor + 'T00:00:00Z');
  return Number.isFinite(+fecha) && fecha.toISOString().slice(0,10) === valor;
}
function telefono(valor) {
  if (typeof valor !== 'string' || !/^[+\d ()-]+$/.test(valor)) return null;
  let n = valor.replace(/[ ()-]/g,'').replace(/^00/,'+');
  if (n.startsWith('+') && !n.startsWith('+54')) return /^\+[1-9]\d{7,14}$/.test(n) ? n.slice(1) : null;
  n = n.replace(/^\+?54(?=\d{10,})/,'').replace(/^9(?=\d{10}$)/,'').replace(/^0/,'');
  if (n.length === 12) n = n.replace(/^(\d{2,4})15(\d{6,8})$/,'$1$2');
  return /^\d{10}$/.test(n) ? '549'+n : null;
}
function instalar(router) {
  router.param('id',(req,res,next,id) => /^[1-9]\d*$/.test(id) && +id<=2147483647 ? next() : res.status(400).json({error:'ID inválido'}));
  router.use((req,res,next) => {
    const b=req.body || {};
    let valido=true;
    if (req.path === '/calendario') valido=fechaValida(req.query.mes+'-01');
    else if (req.path.startsWith('/dia/')) valido=fechaValida(req.path.slice(5));
    else if (req.path.endsWith('/entregar') && req.method==='POST') {
      const km=n => Number.isInteger(n) && n>=0 && n<=2147483647;
      const tipo=b.tipo ?? 'SERVICE', items=b.items ?? [];
      const reparacion=tipo==='REPARACION';
      valido=['SERVICE','REPARACION'].includes(tipo) && require('./comprobante').itemsValidos(items)
        && (!reparacion || (items.length>0 && !b.proximo_service_fecha && b.proximo_service_km==null))
        && fechaValida(b.fecha) && (km(b.km) || (reparacion && b.km==null)) && (!b.proximo_service_fecha || fechaValida(b.proximo_service_fecha))
        && (b.proximo_service_km==null || km(b.proximo_service_km))
        && (b.observaciones==null || (typeof b.observaciones==='string' && b.observaciones.length<=250))
        && (reparacion ? (b.detalle==null || (Array.isArray(b.detalle) && !b.detalle.length)) : Array.isArray(b.detalle) && b.detalle.every(d => d && Number.isInteger(d.concepto_id) && estados.has(d.estado)));
    } else if (req.method==='PUT' || req.method==='POST') {
      valido=Object.entries({nombre:80,apellido:80,auto:120,servicio:Infinity,telefono:25}).every(([k,max]) =>
        typeof b[k]==='string' && b[k].trim().length>0 && b[k].length<=max)
        && (b.duracion_minutos === undefined || (Number.isInteger(b.duracion_minutos) && b.duracion_minutos >= 5 && b.duracion_minutos <= 1440))
        && telefono(b.telefono) && fechaValida(b.fecha) && typeof b.hora==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(b.hora);
    }
    if (!valido) return res.status(400).json({error:'Revisá los datos enviados'});
    next();
  });
}
module.exports={instalar,telefono};
