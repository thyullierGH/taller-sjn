BEGIN;
CREATE TABLE IF NOT EXISTS demo_inicializada (id int PRIMARY KEY);
DO $$
DECLARE
 hoy date := (now() AT TIME ZONE 'America/Argentina/Buenos_Aires')::date;
 turno_previo int;
 ficha_previa int;
BEGIN
 IF EXISTS (SELECT FROM demo_inicializada WHERE id=1) THEN RETURN; END IF;
 INSERT INTO turnos(nombre,apellido,telefono,auto,fecha,hora,servicio)
 SELECT nombre,apellido,'011 5555-0100',auto,hoy+dia,hora::time,servicio FROM (VALUES
 ('Marcos','Benítez','Ford Ranger XLT',0,'09:00','Service de 30.000 km'),
 ('Ana','Sosa','Toyota Yaris',0,'11:30','Cambio de aceite y filtros'),
 ('Lucía','Acosta','Peugeot 208',1,'10:00','Alineación y balanceo'),
 ('Julián','Paz','Renault Sandero',2,'14:00','Revisión de frenos'),
 ('Camila','Díaz','Fiat Cronos',5,'08:30','Rotación de cubiertas'),
 ('Tomás','Vega','Toyota Hilux',7,'15:00','Service de 60.000 km')
 ) AS muestras(nombre,apellido,auto,dia,hora,servicio);
 INSERT INTO turnos(nombre,apellido,telefono,auto,fecha,hora,servicio,estado,archivado_en)
 VALUES('Elena','Ríos','011 5555-0199','Volkswagen Gol',hoy-1,'10:30','Cambio de aceite','ENTREGADO',now()-interval '1 day') RETURNING id INTO turno_previo;
 INSERT INTO fichas(turno_id,fecha,km,proximo_service_km,observaciones)
 VALUES(turno_previo,hoy-1,60400,70400,'Se reemplazaron el aceite y su filtro.') RETURNING id INTO ficha_previa;
 INSERT INTO ficha_detalle(ficha_id,concepto_id,estado)
 SELECT ficha_previa,id,CASE WHEN orden<=2 THEN 'REALIZADO' ELSE 'REVISADO' END FROM ficha_conceptos;
 INSERT INTO demo_inicializada VALUES (1);
END $$;
COMMIT;
