# Levantar el taller en Windows

## Frontend React de SJN Refrigeración

El repositorio del frontend está en `frontend`. Instalalo y compilalo desde la carpeta Taller:

```powershell
npm.cmd ci --prefix frontend
npm.cmd run build --prefix frontend
npm.cmd run demo --prefix backend
```

Abrí [la gestión en React](http://127.0.0.1:3000/gestion/) e iniciá sesión con un usuario creado por el administrador. La interfaz y la API comparten el servidor local. La sesión vence a las ocho horas.

### Crear otro usuario de gestión

En PowerShell 7, con la demo detenida, ejecutá este comando desde la carpeta Taller. La contraseña se ingresa en un aviso enmascarado.

```powershell
Read-Host 'Contraseña del gestor' -MaskInput | node backend/crear-gestor.js nombre_de_usuario
```

Para la base PostgreSQL externa, agregá `--postgres` al comando. El alta se realiza desde la terminal del administrador.

Para iniciar la demo con la reconexión de WhatsApp en pausa, ejecutá `$env:TALLER_PAUSAR_WHATSAPP='true'` antes de `npm.cmd run demo --prefix backend`. El panel de WhatsApp sigue disponible para habilitar el envío cuando quieras probarlo.

## 1. Arrancar la demo

Instalá Node.js 22.9 o posterior. Abrí PowerShell en la carpeta Taller y ejecutá:

```powershell
cd 'C:\Users\USUARIO\Documents\ChatGPT\Taller'
npm.cmd ci --prefix backend
npm.cmd run demo --prefix backend
```

Usá `npm.cmd ci --prefix backend` en la primera instalación o cuando cambien las dependencias. En los siguientes arranques basta con `npm.cmd run demo --prefix backend`. Dejá la terminal abierta y entrá en [el taller](http://127.0.0.1:3000/). La interfaz, la API y la base embebida se levantan juntas. La demo conserva los datos en `base-de-datos/.taller-demo`. Para detenerla, presioná Ctrl+C.

## 2. Preparar las plantillas de WhatsApp

Entrá en [WhatsApp Manager](https://business.facebook.com/wa/manage/message-templates/) con la cuenta del emisor. En **Plantillas de mensajes**, creá las siguientes plantillas de categoría **Utilidad** con variables posicionales. Elegí el idioma que vayas a ingresar en el taller.

- **auto_listo_con_pdf**. Seleccioná **Documento** en el encabezado, adjuntá un [PDF ficticio de ejemplo](output/pdf/ejemplo-service.pdf) y escribí este cuerpo: «Hola {{1}}, tu vehículo {{2}} está listo para retirar en {{3}}. Te adjuntamos la ficha del taller.» Ejemplos de variables: Ana, Toyota Yaris, Mi Taller.
- **recordatorio_turno**. Usá un cuerpo de texto: «Hola {{1}}, te recordamos tu turno en {{2}} para mañana {{3}} a las {{4}}.» Ejemplos de variables: Ana, Mi Taller, 03/12/2026, 10:00.

Enviá las plantillas a revisión y esperá el estado **Aprobada**. Si Meta las muestra con otro código de idioma, ingresá ese código en el taller. El panel actual usa el mismo código para ambas.

## 3. Conectar y probar el envío

Abrí [Configurar WhatsApp](http://127.0.0.1:3000/?whatsapp). En esta computadora el emisor, la versión de Graph y el destinatario de prueba ya están precargados. Ingresá localmente un token vigente del emisor y los nombres e idioma exactos de las plantillas, y tocá **Conectar y enviar prueba**. Si Meta acepta la prueba, la demo guarda las credenciales en el archivo local `backend/.whatsapp-local.json` y las carga al iniciar. Volvé a conectar desde el panel si vence el token.

Al terminar un turno, elegí el tipo de ficha, completala y tocá **Archivar y preparar envío**. El PDF queda en cola y el taller lo intenta enviar automáticamente con WhatsApp conectado. El proceso revisa la cola aproximadamente cada 30 segundos. En la demo, todos los envíos van al celular de prueba configurado.

En **Historial**, abrí la ficha para descargar el PDF y consultar si el mensaje está pendiente o aceptado por Meta. Si la cola sigue pendiente, abrí **Configurar WhatsApp** para ver el último error. El código `132001` indica que Meta no encuentra una plantilla con el nombre y código de idioma enviados.

## 4. Usar PostgreSQL externo

Para operar con una base PostgreSQL externa y configurar el emisor de producción, seguí la [guía del servidor](README.md). Ejecutá un solo servidor en el puerto 3000.
