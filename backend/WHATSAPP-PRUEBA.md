# WhatsApp Cloud API — Prueba de envío y recepción

## Infraestructura existente: Cloudflare Pages → Railway

Para probar el **chatbot en WhatsApp** con un número propio conectado manualmente, usa `https://hub-barber.pages.dev/api/whatsapp/webhook` como callback si ese proyecto Pages apunta al backend de Railway que administrará el número. El `403` público sin token confirma que la ruta responde; no verifica la firma, las credenciales ni la identidad del backend de destino. Antes de cambiar un callback ya existente, confirma con el responsable de Meta qué cuentas lo usan. Utiliza una barbería, un número de negocio y destinatarios autorizados para la prueba. La reserva se escribe en la base del backend al que apunta `BACKEND_URL`; una barbería de prueba en el despliegue actual no equivale a una base aislada.

### Preparar el despliegue

El responsable de Railway debe comprobar el commit desplegado y `BACKEND_URL` en ambos proyectos Pages. El candidato revisado es `d7324a5` o una revisión posterior que contenga sus cambios. Desplegar el monorepo, incluidos el **backend**, `backend/contratos-api`, `admin` y los artefactos de proxy desde `frontend/despliegue/`. No hace falta cambiar el Worker si la versión desplegada ya coincide: conserva el método, la query y las cabeceras, y reenvía el stream del cuerpo sin parsearlo. No debe haber una pantalla de autenticación interactiva ni una regla que reescriba el webhook.

El build de Railway genera Prisma; `start:railway` ejecuta `prisma migrate deploy` antes de arrancar Fastify. Verificar el estado de la base objetivo y sus respaldos antes de autorizar el despliegue. El código actual necesita el historial completo, incluidas:

| Migración | Incluye |
|---|---|
| `20261221100000_conexiones_whatsapp` | Conexiones y estado de conversación por barbería. |
| `20261222100000_ia_whatsapp` | Consumo de IA y bloqueo de conversaciones. |
| `20261223100000_alta_whatsapp` | Intentos de autorización y campos de conexión de Meta, también presentes en el esquema que lee la conexión manual. |

Railway **→ servicio de la API → Variables**:

| Variable | Configuración para la primera prueba |
|---|---|
| `NODE_ENV` | `production`. |
| `DATABASE_URL`, `SECRETO_ENLACES` | Conservar los valores del entorno verificado; no copiar desde `.env` ni rotar el secreto de enlaces como parte de esta conexión. |
| `URL_FRONTEND`, `URL_PANEL_ADMIN` | `https://hub-barber.pages.dev` y `https://hub-barber-panel.pages.dev`, respectivamente, si son los dos sitios del mismo entorno. |
| `WHATSAPP_VERSION_API` | `v25.0`, valor actual del proyecto. |
| `WHATSAPP_APP_SECRET` | App Secret de **la misma app de Meta** que firmará el webhook. |
| `WHATSAPP_TOKEN_VERIFICACION` | Valor aleatorio elegido por el responsable; introducir el mismo en Meta al guardar el callback. |
| `WHATSAPP_CONN_<PHONE_NUMBER_ID>` | Token de acceso de Meta con permiso `whatsapp_business_messaging` y acceso al activo. Para `1505885722610919`, el nombre exacto es `WHATSAPP_CONN_1505885722610919`. La variante con UUID sigue disponible si la corta falta o está vacía. |
| `PERMITIR_WHATSAPP_SIMULADO`, `WHATSAPP_SIGNUP_HABILITADO` | `false`. El alta manual no utiliza las credenciales de Embedded Signup. |
| `WHATSAPP_IA_PROVEEDOR` | `reglas` al probar primero WhatsApp. |
| `RECORDATORIO_HORAS_ANTES` | `2` por defecto; el recordatorio se omite si ya pasó el momento de programarlo. |

No uses `WHATSAPP_TOKEN`, `WHATSAPP_LEGACY_BARBERIA_ID`, `WHATSAPP_PHONE_NUMBER_ID` ni `WHATSAPP_NUMERO` para una nueva conexión dedicada. Los dos últimos son variables de siembra local. Si hay una conexión heredada operativa, no retires su configuración durante la prueba. En Pages solo se necesita el `BACKEND_URL` existente para el proxy; no coloques allí secretos de WhatsApp ni de IA.

`WHATSAPP_APP_SECRET`, `WHATSAPP_TOKEN_VERIFICACION`, `WHATSAPP_IA_PROVEEDOR` y `WHATSAPP_SIGNUP_HABILITADO` se aplican a todo el servicio. Si ya hay otras barberías conectadas, conserva los valores compartidos y valida su compatibilidad antes de cambiarlos. Los comandos reconocidos siguen usando reglas aunque el proveedor de IA esté activo; puedes probar el recorrido determinista sin cambiar el motor global. Tampoco cambies el App Secret para añadir un número cuya cuenta pueda suscribirse a la app existente.

### Vincular y verificar

1. En Meta identifica el **Messaging Account ID** (`WABA ID` en la interfaz), el **Phone Number ID** y el **teléfono visible**. Comprueba que el número propio está registrado y conectado a Cloud API. Si usas un número de prueba de Meta, agrega el destinatario permitido en la configuración de la API. No migres un número de WhatsApp Business en uso para esta primera prueba.
2. Tras aprovisionar el token dedicado en Railway, entra como **superadmin → Barberías → barbería de prueba → Datos → WhatsApp Business → Verificación manual de Meta**. Completa `Phone Number ID`, `WABA ID`, número internacional `+…` y vencimiento si aplica. Pulsa **Verificar número**. BarberHub comprueba el número en Graph y enruta por `metadata.phone_number_id`, único para cada conexión. La verificación manual **no** registra el número en Meta, valida la pertenencia al WABA ni suscribe el webhook; confirma la pertenencia en WhatsApp Manager. Al desvincular manualmente se corta el uso en BarberHub; la suscripción o el permiso en Meta se gestionan allí.
3. En la app de Meta, registra el callback indicado y pega el valor de `WHATSAPP_TOKEN_VERIFICACION` directamente desde el gestor autorizado. **Verificar y guardar** debe devolver `200` con el `hub.challenge` exacto. Suscribe el campo **`messages`** y comprueba también que la app figura en `GET /v25.0/{WABA_ID}/subscribed_apps`. Si falta, un responsable autorizado puede suscribirla con `POST` a esa misma ruta usando `whatsapp_business_management`. Habilitar el campo y suscribir la cuenta son acciones distintas.
4. Usa **Test** junto al campo `messages` para verificar que el evento llega al backend. Una muestra o un evento de estado no demuestra que el número real esté vinculado ni que el bot haya respondido. Para la prueba real, usa un teléfono autorizado que **no figure como barbero ni propietario** de esa barbería; sus números reciben un saludo de equipo.

### Probar una reserva y los avisos

1. En la barbería activa, asegúrate de que haya un servicio activo, un barbero asignado y un horario libre. En **WhatsApp Business** activa la atención por chat y las opciones de servicios, barberos, horarios y reservas. Para la primera pasada, deja desactivados los avisos automáticos; las respuestas del chat siguen funcionando.
2. Desde el teléfono de prueba escribe `hola`, `barberos` y `horarios`. Al consultar disponibilidad selecciona servicio, barbero y fecha. Luego escribe `reservar` y selecciona servicio, barbero, fecha y turno libre. Verifica que el resumen en el chat corresponde a esa barbería y a su zona horaria.
3. Responde `confirmar`: en el panel debe aparecer **una sola** cita `PENDIENTE`. Responde `confirmar cita`: la misma cita debe quedar `CONFIRMADA`. `web` permite comprobar aparte que la invitación firmada abre la web pública correcta. Para limpiar, cancela la cita de prueba mediante el bot o el panel y verifica el estado final.
4. Prueba los avisos en una segunda pasada, habilitando **Avisos al cliente**, **Avisos al barbero** y **Avisos al propietario** solo para contactos de prueba. Cliente: solicitud de confirmación, recordatorio antes del turno y aviso si la barbería cancela; el cliente que nunca escribió no recibe estos avisos. Equipo: nueva cita, confirmada o cancelada. Cada destinatario tiene su propia ventana de 24 h por número de negocio. Fuera de ella se requiere una plantilla aprobada y el consentimiento aplicable. En conexiones dedicadas el nombre e idioma de las plantillas se configuran en el panel de la barbería; las `WHATSAPP_PLANTILLA_*` globales son para el flujo heredado. BarberHub no consulta actualmente el estado de aprobación de plantillas.
5. Para probar IA, configura **un proveedor a la vez** en Railway, verifica que la clave tenga acceso al modelo y prueba una frase informal. `deepseek`: `DEEPSEEK_API_KEY` y `WHATSAPP_IA_DEEPSEEK_MODELO=deepseek-flash`. `openai`: `OPENAI_API_KEY` y `WHATSAPP_IA_OPENAI_MODELO=gpt-6-luna`. Los límites y tarifas exactos están en [`.env.example`](.env.example). La selección del bot real es global para el despliegue; los cupos diarios se contabilizan por barbería y el simulador comparativo solo existe localmente. Volver a `reglas` desactiva las llamadas de IA.

### Qué queda pendiente

- **Embedded Signup v4, Cloud API:** implementado y probado localmente con respuestas simuladas; requiere configuración y revisión de Meta y una prueba con activos reales. [Guía de Embedded Signup](WHATSAPP-EMBEDDED-SIGNUP.md).
- **Coexistence:** deshabilitada. Faltan sincronización de contactos/historial según consentimiento, webhooks asociados y tratamiento del ciclo de vida `account_update`.
- **Operación fiable:** pg-boss procesa y reintenta avisos. El webhook de entrada sigue siendo síncrono y deduplica por ID: un `200` no confirma entrega y un error posterior al registro puede exigir un **mensaje nuevo** una vez corregida la causa. Faltan una cola de entrada persistente y reconciliación de fallos. No se registran como entregados los avisos solamente porque Graph los acepte.

## Alternativa local: invitación web con la conexión heredada

La siguiente prueba usa una instancia local y el token de transición, limitado a **una barbería explícita**. Con el chatbot desactivado, envía una invitación, crea la reserva en la web y vuelve al chat para confirmarla. No se necesita esta alternativa para usar el despliegue existente.

## 1. Configurar la instancia local

1. En Meta Developers abre la app **HUB-BARBER** → **WhatsApp → Configuración de la API**. Selecciona el número de prueba y agrega/verifica tu teléfono de destino en la lista de destinatarios de ese número. Si un token temporal se compartió, revócalo o invalídalo y genera otro. El token de envío necesita acceso al número y permiso `whatsapp_business_messaging`.
2. Crea `backend/.env` a partir de `backend/.env.example` si el archivo aún no existe. Git ignora `backend/.env`. Conserva `DATABASE_URL` apuntando a PostgreSQL **local** y usa un `SECRETO_ENLACES` local. Configura lo siguiente en ese archivo; los textos entre `< >` son instrucciones, no valores literales:

   ```dotenv
   NODE_ENV=development
   WHATSAPP_VERSION_API=v25.0
   WHATSAPP_TOKEN=<token temporal nuevo de Configuración de la API>
   WHATSAPP_LEGACY_BARBERIA_ID=<UUID de la barbería de prueba en el panel>
   WHATSAPP_APP_SECRET=<clave secreta de la app en Configuración de la app → Básica>
   WHATSAPP_TOKEN_VERIFICACION=<valor aleatorio elegido por ti para validar el webhook>
   PERMITIR_WHATSAPP_SIMULADO=false
   URL_FRONTEND=https://<host-accesible-de-la-web-de-reservas>
   ```

   Son tres credenciales distintas: el token de acceso envía mensajes, el App Secret verifica la firma de los POST y el token de verificación se compara durante el GET inicial de Meta. No las pongas en `VITE_*`, en el panel ni en comandos que guarden el secreto en el historial. Reinicia la API cuando cambies el `.env`.
3. Arranca `pnpm dev:backend`, `pnpm dev:frontend` y `pnpm dev:admin` desde la raíz, en terminales separadas. Si el cliente Prisma local está desactualizado, ejecuta `pnpm --filter backend db:generar`; eso no migra ninguna base. Comprueba `http://localhost:3000/salud`. Estas instrucciones suponen que la base local ya tiene el esquema y una barbería con servicios, barberos y horarios de prueba.
4. Entra al panel local (`http://localhost:5174`) como superadmin y abre la ficha de esa barbería activa. Introduce el **Phone Number ID** en **ID del número en Meta** y el número público de prueba en **Número de WhatsApp**. El `Phone Number ID` es el ID incluido en `metadata.phone_number_id`; **no** es el número visible ni el identificador de la cuenta de mensajes (WABA/Messaging Account ID). Si la barbería ya existe, usa el panel: no vuelvas a ejecutar la semilla, porque reemplaza `demo` y sus reservas. `WHATSAPP_PHONE_NUMBER_ID` y `WHATSAPP_NUMERO` del ejemplo son solo entradas de esa semilla.

## 2. URL y suscripción en Meta

| Entorno | Callback URL |
|---|---|
| Backend local sin túnel | `http://localhost:3000/api/whatsapp/webhook` sirve para diagnóstico en tu equipo. Meta no puede acceder a `localhost`. |
| Prueba de Meta con backend local | Abre un túnel HTTPS al puerto 3000, por ejemplo `cloudflared tunnel --url http://localhost:3000` si ya tienes la herramienta. Usa `https://<host-del-túnel-backend>/api/whatsapp/webhook`. Si el túnel cambia de host, actualiza el callback en Meta. |
| Entorno remoto, cuando corresponda | `https://<dominio-público-del-backend>/api/whatsapp/webhook`. No reemplaces un callback de producción para hacer la prueba local. |

Para abrir la invitación desde el móvil, `URL_FRONTEND` debe apuntar a la web de reservas accesible desde ese dispositivo. Si la web también es local, puedes usar un **segundo túnel** al puerto 5173. En PowerShell, antes de arrancar Vite, define `$env:__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS = "<host-del-túnel-frontend>"` (solo el host, sin protocolo). El proxy existente de Vite reenvía `/api` y `/archivos` al backend local. Usa el host del **backend** para el callback y el host de la **web** para la invitación. Usa túneles solo con datos de prueba; evita que proxies o herramientas de inspección guarden la query de verificación y los cuerpos de mensajes.

1. En Meta Developers entra a **WhatsApp → Configuración → Webhook**. Si la app está organizada por casos de uso, entra por **Casos de uso → Conectar con clientes por WhatsApp → Personalizar → Configuración**.
2. Configura la URL pública HTTPS y el mismo valor que pusiste en `WHATSAPP_TOKEN_VERIFICACION`. Pulsa **Verificar y guardar**. BarberHub debe devolver `200` con el `hub.challenge` en texto plano. Los GET se pueden ver en los logs sin los parámetros de la URL.
3. En el objeto `whatsapp_business_account`, suscribe **`messages`**. Es el único campo requerido para este flujo. También transporta estados de mensajes salientes (`sent`, `delivered`, `read`), que BarberHub aún no convierte en eventos del bot.
4. Comprueba que la **app esté suscrita a la cuenta de mensajes del número de prueba**, además de tener el campo `messages` habilitado. Si la prueba de consola funciona pero no llegan mensajes reales, consulta la [Subscribed Apps API de Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/reference/whatsapp-business-account/subscribed-apps-api): `GET /v25.0/<ID_CUENTA_DE_MENSAJES>/subscribed_apps`. Si falta la app, la suscripción se crea con `POST` en la misma ruta, usando una credencial autorizada para administrar esa cuenta (`whatsapp_business_management`). Usa el ID de cuenta de mensajes para esta operación y el `Phone Number ID` para `/{phoneNumberId}/messages`.

## 3. Comprobar el flujo

1. **Probar el número en Meta.** Envía desde **Configuración de la API** el mensaje de prueba que Meta ofrece al destinatario verificado. Si aparecen `sent` y `delivered`, Meta ha enviado el mensaje al teléfono. Esos eventos vienen en `value.statuses`; no prueban que el webhook de BarberHub haya recibido un mensaje **entrante** ni que el bot pueda responder.
2. **Probar BarberHub.** Desde el teléfono autorizado, envía `Hola` al número de prueba. Esto abre la ventana de conversación. Busca un POST con `value.messages[]` y el `metadata.phone_number_id` esperado. En los logs de BarberHub debe aparecer `Mensaje de WhatsApp atendido` con `resultado: invitacion-enviada`; en el teléfono debe llegar la invitación con el botón para abrir la web. No compartas el enlace firmado, los cuerpos de webhook ni capturas que muestren credenciales.
3. **Probar el regreso desde la web.** Abre el enlace, elige un horario futuro y reserva. En la ventana de conversación, BarberHub debe enviar el aviso con los botones de gestión. Pulsa **Confirmar** y comprueba que la agenda cambia de `PENDIENTE` a `CONFIRMADA`. No se valida ningún pago en esta prueba.
4. **Probar sin repetir envíos.** Si Meta reentrega un mensaje con el mismo ID, BarberHub registra `duplicado` y no vuelve a enviar la invitación.

| Si ocurre esto | Revisa |
|---|---|
| El GET de verificación devuelve `403` | El mismo token de verificación en Meta y `backend/.env`, la ruta exacta y el reinicio de la API. |
| El POST devuelve `401` | El App Secret de la misma app que firma el evento y que el túnel/proxy no reescriba el cuerpo ni elimine `X-Hub-Signature-256`. No desactives la firma para probar con Meta. |
| El POST devuelve `200` sin respuesta en el teléfono | Comprueba si era un evento de `statuses`, si la barbería está activa y si el ID coincide. `200` confirma recepción HTTP, no entrega. |
| Graph devuelve código `190`, o HTTP `429` | El código `190` indica un problema con el token; revisa su validez y el subcódigo. Para `429`, espera antes de intentar de nuevo. El webhook actual no reintenta automáticamente la invitación: tras corregir el problema, envía un **mensaje nuevo** desde el teléfono de prueba. |
| El aviso de reserva no llega | Comprueba que el destinatario escribió en las últimas 24 h. Fuera de la ventana, el envío requiere una plantilla aprobada; esta prueba no necesita configurarla. |

Referencias oficiales: [API de mensajes v25.0](https://developers.facebook.com/documentation/business-messaging/whatsapp/reference/whatsapp-business-phone-number/message-api/v25.0.md), [configurar un webhook](https://developers.facebook.com/docs/whatsapp/webhooks/create-webhook-endpoint) y [campo `messages`](https://developers.facebook.com/docs/whatsapp/cloud-api/webhooks/reference/messages).
