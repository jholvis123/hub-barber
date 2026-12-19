# WhatsApp Cloud API — Prueba de envío y recepción

Esta prueba usa una instancia local de BarberHub, una barbería de prueba y la API oficial de Meta. Con el chatbot desactivado, el flujo envía una invitación, crea la reserva en la web y vuelve al chat para confirmarla. Para probar el chatbot desde el panel sin enviar mensajes o configurar un token por barbería, consulta [WhatsApp multibarbería](WHATSAPP-MULTIBARBERIA.md). Esta guía describe la compatibilidad con el token de transición, limitado a **una barbería explícita**.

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
