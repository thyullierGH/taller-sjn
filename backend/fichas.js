const express = require('express');
const {obtenerFicha,generarPDF}=require('./comprobante');
module.exports = function rutas(pool) {
  const router=express.Router();
  router.param('id',(req,res,next,id)=>{
    if(!/^[1-9]\d*$/.test(id) || +id>2147483647) return res.status(400).json({error:'ID inválido'});
    next();
  });
  router.get(['/turno/:id','/turno/:id/pdf'],async(req,res)=>{
    const f=await obtenerFicha(pool,req.params.id);
    if(!f)return res.status(404).json({error:'Ficha no encontrada'});
    if(req.path.endsWith('/pdf')){
      res.attachment('ficha-'+f.turno_id+'.pdf').send(await generarPDF(f));
    }else res.json(f);
  });
  router.delete('/turno/:id',async(req,res)=>{
    const id=req.params.id;
    const cliente=await pool.connect();
    try{
      await cliente.query('BEGIN');
      await cliente.query('SELECT pg_advisory_xact_lock(727001)');
      const {rows}=await cliente.query("SELECT id FROM turnos WHERE id=$1 AND estado='ENTREGADO' FOR UPDATE",[id]);
      if(!rows.length){
        await cliente.query('ROLLBACK');
        return res.status(404).json({error:'Turno archivado no encontrado.'});
      }
      await cliente.query('DELETE FROM avisos_listos WHERE turno_id=$1',[id]);
      await cliente.query('DELETE FROM turnos WHERE id=$1',[id]);
      await cliente.query('COMMIT');
      res.json({ok:true});
    }catch(error){
      await cliente.query('ROLLBACK');
      throw error;
    }finally{cliente.release();}
  });
  return router;
};
