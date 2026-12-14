const { randomBytes, scrypt, timingSafeEqual, createHash } = require('node:crypto');
const { promisify } = require('node:util');
const express = require('express');
const derivar = promisify(scrypt);
const cookie = 'taller_sesion';
const duracion = 8 * 60 * 60 * 1000;
const hashToken = token => createHash('sha256').update(token).digest('hex');

async function crearUsuario(db, usuario, clave) {
  if (!/^[a-z0-9_.-]{3,64}$/.test(usuario) || typeof clave !== 'string' || clave.length < 10 || clave.length > 128) {
    throw Error('Usá un usuario de 3 a 64 caracteres y una contraseña de 10 a 128 caracteres.');
  }
  const sal = randomBytes(16).toString('hex');
  const hash = await derivar(clave, sal, 64);
  await db.query('INSERT INTO usuarios_gestion(usuario,clave_hash) VALUES ($1,$2)', [usuario, sal + ':' + hash.toString('hex')]);
}

function autenticacion(pool,{cookieSegura=false}={}) {
  const router = express.Router();
  const cookieOpciones = { httpOnly:true, sameSite:'strict', path:'/api' };
  let intentos = 0, reinicio = 0, verificando = false;
  router.use((_req,res,next) => { res.set('Cache-Control','no-store'); next(); });

  async function exigirSesion(req,res,next) {
    res.set('Cache-Control','no-store');
    const bearer = /^Bearer ([a-f0-9]{64})$/i.exec(req.get('authorization') || '')?.[1];
    const token = bearer || /(?:^|;\s*)taller_sesion=([a-f0-9]{64})(?:;|$)/.exec(req.get('cookie') || '')?.[1];
    if (!token) return res.status(401).json({error:'Iniciá sesión para continuar.'});
    const tokenHash = hashToken(token);
    const {rows} = await pool.query(`SELECT u.usuario AS username FROM sesiones_gestion s
      JOIN usuarios_gestion u ON u.id=s.usuario_id WHERE s.token_hash=$1 AND s.vence_en>now()`,[tokenHash]);
    if (!rows.length) return res.status(401).json({error:'La sesión venció o se cerró. Volvé a iniciar sesión.'});
    req.usuarioGestion = rows[0];
    req.sesionGestion = tokenHash;
    next();
  }

  router.post('/login',async(req,res) => {
    const {username,password} = req.body || {};
    if (typeof username!=='string' || username.length>64 || typeof password!=='string' || !password || password.length>128)
      return res.status(400).json({error:'Ingresá usuario y contraseña válidos.'});
    if (Date.now()>=reinicio) { intentos=0; reinicio=Date.now()+60000; }
    if (verificando || intentos>=10) return res.status(429).json({error:'Demasiados intentos. Esperá un momento antes de volver a intentar.'});
    verificando=true;
    intentos++;
    try {
      const {rows:[usuario]} = await pool.query('SELECT id,usuario,clave_hash FROM usuarios_gestion WHERE usuario=$1',[username.trim().toLowerCase()]);
      const [sal, esperado] = (usuario?.clave_hash || '0'.repeat(32)+':'+ '0'.repeat(128)).split(':');
      const calculado = await derivar(password,sal,64);
      if (!timingSafeEqual(Buffer.from(esperado,'hex'),calculado) || !usuario)
        return res.status(401).json({error:'Usuario o contraseña incorrectos.'});
      const token=randomBytes(32).toString('hex');
      await pool.query('DELETE FROM sesiones_gestion WHERE vence_en<=now()');
      await pool.query('INSERT INTO sesiones_gestion VALUES ($1,$2,$3)',[hashToken(token),usuario.id,new Date(Date.now()+duracion)]);
      intentos=0;
      res.cookie(cookie,token,{...cookieOpciones,maxAge:duracion,secure:cookieSegura||req.secure});
      res.json({user:{username:usuario.usuario}});
    } finally { verificando=false; }
  });
  router.get('/me',exigirSesion,(req,res)=>res.json({user:req.usuarioGestion}));
  router.post('/logout',exigirSesion,async(req,res)=>{
    await pool.query('DELETE FROM sesiones_gestion WHERE token_hash=$1',[req.sesionGestion]);
    res.clearCookie(cookie,{...cookieOpciones,secure:cookieSegura||req.secure}).json({ok:true});
  });
  return {router,exigirSesion};
}
module.exports={autenticacion,crearUsuario};
