BEGIN;
CREATE TABLE IF NOT EXISTS turnos (
 id SERIAL PRIMARY KEY, nombre varchar(80) NOT NULL, apellido varchar(80) NOT NULL,
 telefono varchar(25) NOT NULL, auto varchar(120) NOT NULL, fecha date NOT NULL,
 hora time NOT NULL, servicio text NOT NULL, estado varchar(12) NOT NULL DEFAULT 'PENDIENTE'
 CHECK (estado IN ('PENDIENTE','ENTREGADO','CANCELADO')), recordatorio_enviado boolean NOT NULL DEFAULT false,
 creado_en timestamptz NOT NULL DEFAULT now(), archivado_en timestamptz
);
CREATE INDEX IF NOT EXISTS idx_turnos_fecha ON turnos(fecha);
CREATE INDEX IF NOT EXISTS idx_turnos_estado ON turnos(estado);
CREATE TABLE IF NOT EXISTS ficha_conceptos (
 id serial PRIMARY KEY, nombre varchar(60) UNIQUE NOT NULL, orden int NOT NULL
);
INSERT INTO ficha_conceptos(nombre,orden) VALUES ('Cambio de Aceite',1),('Filtro de aceite',2),
 ('Filtro de aire',3),('Filtro de comb.',4),('Filtro Polen AC',5),('Aceite Caja',6),
 ('Alineación',7),('Balanceo',8),('Rotación',9),  ('Cambio de cubiertas', 10), ('Cambio pastilla freno', 11), 
 ('Rectificar campana y cinta', 12),('Distribución', 13), ('Cambio refrigerante', 14) ON CONFLICT(nombre) DO NOTHING;
CREATE TABLE IF NOT EXISTS fichas (
 id serial PRIMARY KEY, turno_id int UNIQUE NOT NULL REFERENCES turnos ON DELETE CASCADE,
 fecha date NOT NULL, km int NOT NULL, proximo_service_fecha date, proximo_service_km int,
 observaciones text, creado_en timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS ficha_detalle (
 id serial PRIMARY KEY, ficha_id int NOT NULL REFERENCES fichas ON DELETE CASCADE,
 concepto_id int NOT NULL REFERENCES ficha_conceptos, estado varchar(14) NOT NULL DEFAULT 'NO_REALIZADO'
 CHECK(estado IN ('REALIZADO','REVISADO','NO_REALIZADO')), UNIQUE(ficha_id,concepto_id)
);
-- El aviso sigue disponible aunque la ficha salga del historial antes del envío.
CREATE TABLE IF NOT EXISTS avisos_listos (
 turno_id int PRIMARY KEY, telefono varchar(25) NOT NULL, variables jsonb NOT NULL
);
ALTER TABLE fichas ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'SERVICE' CHECK(tipo IN ('SERVICE','REPARACION'));
ALTER TABLE fichas ALTER COLUMN km DROP NOT NULL;
ALTER TABLE fichas ADD COLUMN IF NOT EXISTS items jsonb NOT NULL DEFAULT '[]';
ALTER TABLE avisos_listos ADD COLUMN IF NOT EXISTS pdf bytea;
ALTER TABLE fichas ADD COLUMN IF NOT EXISTS wa_mensaje_id text;
-- Cambio de cubiertas: además de los estados de siempre, admite 2 cubiertas, 4 cubiertas y no revisado.
ALTER TABLE ficha_detalle DROP CONSTRAINT IF EXISTS ficha_detalle_estado_check;
ALTER TABLE ficha_detalle ADD CONSTRAINT ficha_detalle_estado_check
  CHECK (estado IN ('REALIZADO','REVISADO','NO_REALIZADO','CAMBIO_2','CAMBIO_4','NO_REVISADO'));
CREATE TABLE IF NOT EXISTS usuarios_gestion (
  id serial PRIMARY KEY, usuario text NOT NULL UNIQUE, clave_hash text NOT NULL
);
CREATE TABLE IF NOT EXISTS sesiones_gestion (
  token_hash text PRIMARY KEY, usuario_id int NOT NULL REFERENCES usuarios_gestion(id) ON DELETE CASCADE,
  vence_en timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sesiones_gestion_vence ON sesiones_gestion(vence_en);
COMMIT;
ALTER TABLE turnos ADD COLUMN IF NOT EXISTS duracion_minutos integer NOT NULL DEFAULT 60
  CHECK (duracion_minutos BETWEEN 5 AND 1440);
CREATE TABLE IF NOT EXISTS agenda_suscripcion (
 id integer PRIMARY KEY CHECK (id=1),
 token text NOT NULL
);
