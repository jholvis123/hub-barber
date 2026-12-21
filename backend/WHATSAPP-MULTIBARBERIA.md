# WhatsApp por barbería

El flujo web sigue disponible. Con el chatbot desactivado se conserva la invitación automática; con el chatbot activo, el menú ofrece `web` para emitir la misma invitación firmada. Los botones de confirmación de las tarjetas existentes siguen funcionando.

## Probar desde el panel local

1. Con `DATABASE_URL` apuntando a una **base local de desarrollo**, aplica la migración `20261221100000_conexiones_whatsapp` junto con las anteriores y regenera el cliente Prisma. No necesitas un número de Meta, un túnel ni un proveedor de IA.
2. Desde **Ajustes → WhatsApp Business** (dueño) o **Datos de la barbería → WhatsApp Business** (superadmin), activa el chatbot y guarda sus opciones. Crea antes al menos un servicio, un barbero asignado al servicio y un horario laboral.
3. En **Simulador local**, escribe `hola`, `reservar`, selecciona servicio y barbero por número, indica la fecha `AAAA-MM-DD`, elige una hora y escribe `confirmar`. La cita entra como `PENDIENTE`. Usa `confirmar cita` para confirmarla o `cancelar` para seleccionar y cancelar una cita del cliente simulado.
4. Usa `menú` para reiniciar el recorrido y `más` / `anterior` para cambiar de página cuando hay varias opciones. El estado vence tras 30 minutos sin actividad. El simulador usa un cliente ficticio distinto por sesión y un espacio de conversación separado. **Sí crea citas en la base local**, pero sus operaciones de reserva no publican trabajos de mensajería ni llaman a Graph API. Solo se registra con `NODE_ENV=development` y un host PostgreSQL de loopback.

## Conexión independiente

- `ConexionWhatsapp` mantiene un registro por barbería y un `Phone Number ID` único. Identifica la cuenta de mensajes, el número público, la última verificación y las fechas de expiración y desvinculación. El webhook conserva su URL y resuelve por `metadata.phone_number_id`.
- Aprovisiona el token manual en el entorno **del servidor**, bajo `WHATSAPP_CONN_<PHONE_NUMBER_ID>`, por ejemplo `WHATSAPP_CONN_1505885722610919`. No incluyas el UUID en la variable nueva. Si la variable corta está ausente o vacía, se acepta `WHATSAPP_CONN_<UUID_DE_BARBERIA>_<PHONE_NUMBER_ID>`, con el UUID en mayúsculas y `_` en lugar de guiones. Si ambas tienen valor, se usa la corta; un rechazo de Graph no provoca otro intento con la anterior.
- PostgreSQL conserva la relación con la barbería y el índice único del `Phone Number ID`. Las escrituras del panel comprueban ambas formas de vinculación (dedicada y ficha heredada) bajo el mismo bloqueo por número. Antes de un envío, el canal comprueba que la conexión corresponde a la barbería y sigue vigente; tener una variable no autoriza a enviar ni cambia la barbería vinculada. El panel no acepta ni devuelve tokens. El cambio de nombre **no requiere una migración nueva**.
- Desde el panel de superadmin guarda el `Phone Number ID`, el identificador de cuenta de mensajes y el teléfono internacional. **Verificar número** consulta Graph con la credencial dedicada y compara el identificador y el número devuelto antes de registrar la verificación. Este chequeo no abre la ventana de conversación ni demuestra entrega real; el WABA se registra como dato de configuración para coordinar la suscripción. La firma sigue perteneciendo a la app de Meta que recibe el webhook central.
- Para rotar, provisiona el token nuevo y vuelve a verificar. Las conexiones existentes pueden conservar su variable anterior. **Desvincular** bloquea el uso de la conexión en BarberHub; para retirar el acceso en Meta hay que revocarlo allí. Un número gestionado nunca cae al token global por error, vencimiento o revocación. Embedded Signup continúa usando su credencial cifrada, no estas variables.
- Para mantener una barbería del esquema anterior, declara su UUID en `WHATSAPP_LEGACY_BARBERIA_ID` junto con `WHATSAPP_TOKEN`. Sus plantillas globales siguen vigentes mientras no conecte su propio número. Una conexión dedicada tiene plantillas e idioma propios y exige sus propias credenciales.
- El panel del dueño muestra el estado de [Embedded Signup v4](WHATSAPP-EMBEDDED-SIGNUP.md) y ofrece el flujo de Meta cuando se configura. Para la verificación manual y primera reserva sobre el despliegue existente, usa la [guía de prueba real](WHATSAPP-PRUEBA.md#infraestructura-existente-cloudflare-pages--railway).

## Avisos y extensiones

Los avisos usan `NotificadorReservasCola`, los workers de pg-boss y el canal autorizado de la barbería. Los ajustes distinguen cliente, barbero y propietario; una tarea encolada vuelve a leerlos antes del envío. Se respetan las ventanas y plantillas configuradas. Una reserva ya confirmada no recibe una solicitud de confirmación tardía.

`InterpretadorConversacion` admite [DeepSeek y OpenAI](WHATSAPP-IA.md) para clasificar intenciones sin acceder a SQL ni escribir reservas directamente. `PasarelaQr` separa un futuro prepago bancario de `Cobro` y `CerrarCita`; todavía no tiene proveedor.

Por verificar con una cuenta autorizada: suscripción efectiva del WABA a la app, envío/recepción real, plantillas aprobadas y apertura del enlace público desde el móvil. Los reintentos de pg-boss se aplican a los avisos; el webhook entrante conserva el procesamiento síncrono y la deduplicación de la integración original.
