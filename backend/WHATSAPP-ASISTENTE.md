# Asistente de WhatsApp: auditoría y entrega local

## Diagnóstico

| Área | Hallazgo y corrección |
|---|---|
| Motor y reglas | El motor ya separaba interpretación y ejecución. **Web primero** para todas las barberías: el chat conversa y muestra servicios, precios, fotos, horario y horas libres, y toda cita nueva se cierra en la página de reservas con el servicio y el barbero ya elegidos. Ya no existe el ajuste «reservar por chat». Confirmar, cancelar y cambiar la hora de una cita existente siguen en el chat, porque la web todavía no mueve citas. El motor de reserva por chat queda como opción interna (`reservaEnChat`), solo para la prueba de IA con datos ficticios y para las pruebas automáticas. |
| Saludos y menús | El transporte reemplazaba el primer saludo y las aclaraciones sin contexto por la misma tarjeta de bienvenida. El menú queda para cuando se solicita; ante una consulta ambigua se pide el dato necesario, y tras varios intentos se ofrece atención humana. |
| Catálogo y agenda | Ya existían el catálogo cacheado por revisión, la disponibilidad por rango, alternativas, propuestas y bloqueos de agenda. Se reutilizan. Una ficha muestra datos del catálogo y puede abrir la disponibilidad de ese servicio sin exigir un barbero. Los botones de una propuesta están asociados a su servicio, barbero, horario y cotización. |
| Revalidación | La creación ya recalculaba la disponibilidad y el precio, pero podía cobrar el precio actualizado sin que el cliente lo hubiera visto. Ahora se compara la cotización aceptada con el servicio que usa el backend para crear la cita. Si cambió el precio, la duración o la moneda, se pide una propuesta nueva. |
| Memoria y autorización | Se reutiliza el hilo por barbería, número y cliente, con expiración y turnos minimizados. Apagar la memoria elimina las preferencias de turnos anteriores; se mantienen los datos indispensables de la operación en curso. Historial de visitas y tarjeta de sellos se consultan localmente por el teléfono verificado, solo cuando se piden. |
| Webhook y BYOK | Se conservan firma, datos de la cuenta y del número, deduplicación, turnos exclusivos, cuotas y proveedor de conversación seleccionado. El proveedor recibe datos acotados; nunca ejecuta una reserva ni recibe el historial privado de visitas o sellos. |

## Funcionalidades disponibles

- **Cliente:** consulta servicios, precio, duración, descripción y especialidad; pide disponibilidad y alternativas, consulta sus citas, reserva, cancela o reprograma. Puede escribir el nombre del servicio, decir «reservar ese servicio» o usar las opciones interactivas. Si no hay identificación telefónica verificable, las operaciones sobre citas siguen requiriendo identificación.
- **Catálogo visual:** usa la foto existente o la portada del video de la barbería, con el conversor y la caché de medios de Meta existentes. Ante un fallo de la imagen, se conservan el texto y las opciones. Texto, fotos, botones y listas usan límites del canal. Los enlaces siguen disponibles para solicitudes expresas y flujos heredados, como una barbería sin chatbot activo.
- **Fidelización:** «mis sellos» o «mi tarjeta de sellos» usa el mismo saldo, meta y recompensa del sistema de fidelización. La tarjeta PNG se acompaña de un resumen en texto. No se inicia un canje ni se envían campañas al hacer la consulta.
- **Equipo:** «mi agenda de hoy» muestra citas vigentes. El barbero recibe solo su agenda; el propietario identificado recibe la de su barbería. Se conservan las notificaciones y los botones autorizados de confirmación/cancelación existentes. Dentro de la ventana de WhatsApp, el recordatorio permite iniciar una reprogramación de la cita propia y luego exige confirmación del nuevo horario.
- **Panel:** se conserva la configuración de personalidad, memoria, límites, funciones, atención humana y proveedores. Se añaden controles de voz y fotos de catálogo. El simulador local previsualiza las fotos existentes, botones y listas; el BYOK ficticio previsualiza las opciones generadas para su escenario.

## Habilitación de voz

La voz está apagada por defecto. Para usarla se necesitan `WHATSAPP_IA_DATOS_REALES=true`, la opción **Transcribir notas de voz** de la barbería y una credencial provisionada en servidor como `WHATSAPP_VOZ_GROQ_<UUID_DE_LA_BARBERÍA>`, en mayúsculas y con los guiones del UUID reemplazados por guiones bajos. La clave de voz es independiente de las ocho conexiones BYOK de conversación; no existe credencial de respaldo de otra barbería. Antes de activarla, el responsable de la barbería debe contar con autorización para el tratamiento por Groq y comunicarlo en su aviso de privacidad.

El backend descarga la nota desde Meta para el número receptor autorizado, sin aceptar URLs del webhook, y limita tamaño (1 MiB), formato (Ogg/Opus mono), duración (30 s) y concurrencia de decodificación. Usa `whisper-large-v3-turbo`, la cuota de solicitudes de la barbería y del cliente y las métricas existentes. Groq recibe solo el audio normalizado; el registro de entrada guarda un marcador de nota de voz. El texto resultante pasa por las reglas de conversación y minimización existentes. Una transcripción no confirma una cita; el cliente escribe la confirmación o toca el botón. Si falla el proceso, se pide continuar escribiendo.

## WhatsApp Cloud API y evaluación

Se revisaron las referencias oficiales de Meta sobre [medios](https://developers.facebook.com/documentation/business-messaging/whatsapp/business-phone-numbers/media/), [botones](https://developers.facebook.com/docs/whatsapp/cloud-api/messages/interactive-reply-buttons-messages/), [listas](https://developers.facebook.com/docs/whatsapp/cloud-api/messages/interactive-list-messages/), [botones con URL](https://developers.facebook.com/docs/whatsapp/cloud-api/messages/interactive-cta-url-messages/) y [WhatsApp Flows](https://developers.facebook.com/docs/whatsapp/flows/guides/sendingaflow/). Los recordatorios fuera de la ventana de atención conservan el uso de plantillas aprobadas. Para voz se usó la [referencia de Groq](https://console.groq.com/docs/speech-to-text).

Groq figura primero en el comparador cuando tiene una credencial verificada. La comparación existente usa el mismo escenario ficticio con memoria separada por modelo, autorización de consumo por destino, respuesta, validación, tokens y latencia. La naturalidad se evalúa leyendo las respuestas del mismo guion. Las validaciones de esta entrega se hicieron con servicios simulados: no hay resultados de calidad, latencia ni costo medido contra Groq u otro proveedor real.

## Alcance y validación

- Verificado en PostgreSQL desechable: conversación y reserva completa, cotización modificada, memoria, concurrencia, aislamiento, fallo de IA, cambio de proveedor, atención mixta y traslado local de número.
- Verificado con pruebas del canal: imagen PNG de sellos, fotografía de catálogo, botones, listas y límites; voz con una nota Ogg/Opus generada localmente, rechazo de archivos largos, deduplicación, aislamiento de la descarga y fallo de Groq simulado.
- Tras integrar el guion general, compilaron backend, panel y frontend. Pasaron 423 pruebas del backend con PostgreSQL local, 22 del panel y 28 del frontend. Se omitieron 10 pruebas condicionadas a otras configuraciones locales o credenciales. En la entrega inicial se verificaron en Chromium a 390 px los controles de reserva y voz y la previsualización de foto, botones y lista.
- El motor admite una intención principal y una consulta asociada de precio, servicios o barberos; no ejecuta cadenas arbitrarias de operaciones. El historial permite consultar últimas visitas y hábitos, pero no selecciona automáticamente por el cliente.
- **Guion general integrado:** el equipo puede registrar llegada o inasistencia y bloquear horas desde WhatsApp. El guion se edita en el panel y conserva las fotos de referencia, los avisos al equipo y la derivación a una persona.
- **Pendiente:** Flows publicados por WABA, encuestas y recomendaciones proactivas con consentimiento y plantillas, y finalización de citas por WhatsApp. No se crearon ni publicaron activos remotos de Meta.
