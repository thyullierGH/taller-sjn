const { readFile } = require('node:fs/promises');
const { existsSync } = require('node:fs');
const path = require('node:path');
const { crearUsuario } = require('./auth');

async function iniciar() {
  const env = path.join(__dirname,'.env');
  if (existsSync(env)) process.loadEnvFile(env);
  const [usuario, modo] = process.argv.slice(2);
  if (!usuario || (modo && modo !== '--postgres')) throw Error('Uso: node crear-gestor.js usuario [--postgres]');
  if (process.stdin.isTTY) throw Error('Ingresá la contraseña por entrada estándar con el procedimiento del tutorial.');
  process.stdin.setEncoding('utf8');
  let entrada = '';
  for await (const fragmento of process.stdin) entrada += fragmento;
  const clave = entrada.replace(/\r?\n$/, '');
  let db;
  try {
    const carpetaBase = path.join(__dirname,'..','base-de-datos');
    const schema = await readFile(path.join(carpetaBase,'schema.sql'),'utf8');
    if (modo === '--postgres') {
      if (!process.env.DATABASE_URL) throw Error('Falta DATABASE_URL en .env.');
      if (clave.length < 14 || clave.toLowerCase().includes(usuario.toLowerCase()))
        throw Error('Para producción usá una contraseña nueva de al menos 14 caracteres, sin el nombre de usuario.');
      db = new (require('pg').Pool)({connectionString:process.env.DATABASE_URL});
      await db.query(schema);
    } else {
      const carpeta = path.join(carpetaBase,'.taller-demo');
      if (!existsSync(carpeta)) throw Error('Iniciá el taller una vez para crear la base e intentá con el servidor detenido.');
      db = new (require('@electric-sql/pglite').PGlite)(carpeta);
      await db.exec(schema);
    }
    await crearUsuario(db,usuario,clave);
    console.log('Usuario creado.');
  } catch (error) {
    if (error.code === '23505') throw Error('Ese usuario ya existe.');
    throw error;
  } finally {
    if (db) await (modo === '--postgres' ? db.end() : db.close());
  }
}
iniciar().catch(error=>{console.error(error.message);process.exitCode=1;});
