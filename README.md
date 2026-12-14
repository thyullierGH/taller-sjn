# Backend de turnos del taller

## Demo local con interfaz

Ejecutá `npm.cmd run demo --prefix backend` desde esta carpeta y abrí http://127.0.0.1:3000. La primera ejecución carga seis turnos pendientes y una ficha archivada. La demo guarda los cambios en base-de-datos/.taller-demo, usa PostgreSQL embebido y mantiene los avisos pendientes hasta conectar WhatsApp. Para repetir las pruebas automáticas, ejecutá `npm.cmd test --prefix backend`.

## Servidor con PostgreSQL externo

Requiere Node.js 22.9 o posterior y una base PostgreSQL. Desde PowerShell, en la carpeta del proyecto, ejecutá `npm.cmd ci --prefix backend` y `Copy-Item backend/.env.example backend/.env`. Si la base todavía no existe, creala con `createdb taller` usando un usuario de PostgreSQL con permisos. En backend/.env completá DATABASE_URL con la conexión a esa base. Ejecutá `npm.cmd start --prefix backend`. El servidor aplica schema.sql al inicio, incluidas las tablas originales y la cola de avisos. Atiende en http://127.0.0.1:3000. La API está pensada para uso local.

## Rutas para el frontend

| Acción | Método y ruta |
|---|---|
| Consultar estado de la API y conexión a la base | GET /api/health |
| Ver cantidad de turnos pendientes por día | GET /api/turnos/calendario?mes=2027-01 |
| Cargar las tarjetas ordenadas por hora | GET /api/turnos/dia/2027-01-10 |
| Agregar turno | POST /api/turnos |
| Editar o cancelar un pendiente | PUT o DELETE /api/turnos/:id |
| Obtener datos precargados, conceptos y opciones | GET /api/turnos/:id/entrega |
| Guardar ficha y archivar | POST /api/turnos/:id/entregar |
| Buscar por nombre, apellido o auto | GET /api/turnos/historial/lista?buscar= |
| Recuperar la ficha y sus controles | GET /api/fichas/turno/:id |

Enviá JSON con Content-Type application/json. Para crear o editar enviá nombre, apellido, telefono, auto, fecha (AAAA-MM-DD), hora (HH:MM) y servicio. El alta devuelve el id. Se admiten celulares argentinos con código de área y números internacionales con prefijo +.

Para entregar, enviá fecha, km (entero desde cero) y detalle (una entrada con concepto_id y estado por cada concepto devuelto por el formulario). Los estados disponibles son REALIZADO, REVISADO y NO_REALIZADO. Podés agregar proximo_service_fecha, proximo_service_km y observaciones (hasta 250 caracteres). La respuesta 201 incluye ficha_id y aviso EN_COLA. La entrega número 71 elimina en la misma transacción el turno entregado más antiguo, junto con su ficha y detalle.

## WhatsApp

Con WA_DRY_RUN=true los envíos están pausados. Al activar el envío real se procesan también los avisos de entrega pendientes. Usá una base separada para los ensayos.

Para activar el envío, configurá el ID de teléfono, token, versión habilitada de Graph API (con prefijo v), nombre del taller, idioma y nombres de las plantillas aprobadas en Meta. Poné WA_DRY_RUN=false y reiniciá el servidor. Las dos plantillas usan parámetros de texto posicionales en el cuerpo. Estos textos muestran el orden esperado.

- Recordatorio de turno. «Hola {{1}}, te recordamos tu turno en {{2}} para mañana {{3}} a las {{4}}.»
- Entrega con PDF. Configurá WA_TEMPLATE_PDF con una plantilla aprobada con encabezado de tipo documento y tres variables de texto en el cuerpo. Ejemplo «Hola {{1}}, tu {{2}} está listo para retirar en {{3}}. Te adjuntamos la ficha del taller.» WA_TEMPLATE_LISTO sigue disponible para los avisos de texto encolados por la versión anterior.

Con el servidor encendido, el recordatorio se intenta a partir de las 24 horas previas al turno, en hora de Buenos Aires. Se incluyen turnos cargados más tarde ese mismo día y se reintentan errores hasta el final del día anterior. Los avisos de entrega quedan pendientes hasta que Meta acepte el mensaje. Una interrupción entre la aceptación de Meta y la confirmación en la base puede ocasionar un envío duplicado.

## Pruebas

Ejecutá `npm.cmd test --prefix backend`. La suite crea una base PostgreSQL embebida en memoria (PGlite), levanta la API en un puerto local temporal y simula el transporte de WhatsApp. Usa datos ficticios y no requiere .env.

## Fichas de service y reparación

En Terminar / Listo elegí el tipo de ficha. Service conserva los nueve controles y admite trabajos y repuestos opcionales. Reparación admite kilometraje opcional y requiere al menos una línea que describa el arreglo o la pieza. Cada línea lleva cantidad y precio unitario en pesos argentinos. Para trabajos sin cargo, ingresá cero. Las fichas anteriores se identifican como service y muestran “Sin importes registrados”.

La API de entrega acepta tipo (SERVICE o REPARACION) e items (lista con clase TRABAJO o REPUESTO, descripcion, cantidad entera y centavos por unidad). En reparaciones omití los controles y el próximo service. GET /api/fichas/turno/:id/pdf descarga el comprobante. El envío guarda una copia del PDF en la cola junto con la entrega. Al procesarla, sube el archivo a Meta y manda la plantilla con el documento adjunto. En la demo, Configurar WhatsApp permite conectar el emisor de Meta, probar hello_world y activar envíos reales únicamente a WA_DEMO_DESTINO. El historial distingue los mensajes aceptados por Meta de los pendientes. Para mantener la configuración entre reinicios, usá .env con los campos de Meta y WA_DRY_RUN=false.
