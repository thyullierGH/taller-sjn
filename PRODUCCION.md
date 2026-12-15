# Publicar el taller

## Railway con React y PostgreSQL en el mismo proyecto

1. Subí el contenido del paquete de despliegue a un **repositorio privado**. Debe incluir las carpetas backend, frontend y base-de-datos, además de Dockerfile y railway.json en la raíz. No subas `.env`, `.whatsapp-local.json`, la base de la demo ni PDFs de clientes.
2. Creá un proyecto en Railway, agregá **PostgreSQL** y conectá el repositorio como otro servicio. Dejá la raíz del servicio en la raíz del repositorio. Railway leerá el Dockerfile y compilará React. El chequeo de salud es `/api/health`.
3. En el servicio de la aplicación, generá un dominio HTTPS y configurá estas variables. Si el servicio de base tiene otro nombre, reemplazá `Postgres` por ese nombre.

   ```dotenv
   DATABASE_URL=${{Postgres.DATABASE_URL}}
   APP_ORIGIN=https://TU-DOMINIO.up.railway.app
   WA_DRY_RUN=true
   ```

   Usá una sola réplica y desactivá **Serverless** en el servicio para que el proceso de recordatorios siga corriendo. La base necesita su volumen persistente y copias de seguridad. Dejala en la red privada. El backend crea las tablas al arrancar. Si van a migrar la base anterior, definan qué fichas y avisos quieren importar antes de activar WhatsApp.
4. Con el servicio arriba, entrá con `railway ssh` al contenedor del backend. Creá el gestor con una contraseña nueva. En el shell Linux:

   ```sh
   cd /app/backend
   stty -echo
   IFS= read -r clave
   stty echo
   printf '%s\n' "$clave" | node crear-gestor.js leandrofranzen --postgres
   unset clave
   ```

   Abrí `https://TU-DOMINIO.up.railway.app/gestion/` desde el celular y probá el login, la agenda y el PDF.

## Activar Meta

Configurá `WA_PHONE_ID`, `WA_TOKEN` y `WA_GRAPH_VERSION` con el emisor de producción. Agregá `WA_LANG`, `WA_TEMPLATE_PDF` y `WA_TEMPLATE_RECORDATORIO` con los valores aprobados **en la cuenta de ese emisor**. El PDF requiere encabezado de documento y tres variables posicionales. El recordatorio usa cuatro. El gestor no tiene que ingresar el token. Los avisos usan el teléfono del turno.

Revisá la cola antes de poner `WA_DRY_RUN=false`. Al activar el emisor se reintentan los PDFs encolados. Hacé una entrega y agendá un turno de prueba para un celular autorizado. El recordatorio se intenta desde las 24 horas anteriores, según la hora de Buenos Aires, y vence al terminar el día anterior. “Aceptado por Meta” es el estado que el taller recibe de la API. La confirmación de entrega requiere Webhooks.

## Frontend separado en Vercel, si lo prefieren

Usá `frontend` como raíz del proyecto Vite. Confirmá que el build usa `VERCEL=1` para servir la agenda desde `/`. Agregá un `frontend/vercel.json` con este rewrite y reemplazá el dominio:

```json
{
  "rewrites": [
    { "source": "/api/:path*", "destination": "https://TU-API.up.railway.app/api/:path*" }
  ]
}
```

En Railway, cambiá `APP_ORIGIN` por el origen HTTPS del frontend de Vercel, sin barra final. El navegador sigue pidiendo `/api` al mismo origen de la agenda, incluida la descarga de PDF con su cookie de sesión. Probá login, alta, cierre de sesión y descarga desde el dominio final. El plan Hobby de Vercel es para uso personal no comercial.
## Google Calendar

1. Desde la cuenta de Leandro, creá un calendario secundario llamado **Turnos del taller**.
2. Habilitá **Google Calendar API** en Google Cloud y creá una cuenta de servicio con una clave JSON.
3. En Google Calendar, compartí solo **Turnos del taller** con el correo de la cuenta de servicio y elegí **Hacer cambios en eventos**. Abrí **Integrar calendario** y copiá su ID.
4. En Variables del servicio de la app en Railway, agregá **GOOGLE_CALENDAR_ID** con ese ID y **GOOGLE_SERVICE_ACCOUNT_JSON** con el JSON completo de la clave. Guardá la clave solo en las variables privadas del servicio.
5. Desplegá el servicio y comprobá en un turno de prueba que el evento aparece, cambia de horario al editar y desaparece al cancelar. Activá la visibilidad de **Turnos del taller** en Google Calendar del celular.

La app revisa cambios cada 30 segundos. Los turnos futuros pendientes existentes también entran en la sincronización al activarla. Apagar o cambiar el calendario de destino requiere revisar los eventos previamente sincronizados.
