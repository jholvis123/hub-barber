# Asistente de WhatsApp con claves por barbería (BYOK)

Cada barbería tiene sus propios ajustes, clave, aprobación y cupos. Solo `SUPERADMIN` puede consultar estos datos o modificarlos. Sin una configuración activa, verificada y aprobada, el número continúa atendiendo por reglas si las respuestas automáticas están habilitadas. Las claves globales anteriores **no se usan en WhatsApp real**. Se conservan para el simulador comparativo, disponible solo para superadmin en desarrollo con PostgreSQL local.

| Proveedor | Modelo permitido en el panel | API |
|---|---|---|
| Google Gemini | [`gemini-3.5-flash-lite`](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) | [`generateContent`](https://ai.google.dev/api/generate-content), salida JSON y cabecera `x-goog-api-key`. |
| OpenAI | [`gpt-6-luna`](https://developers.openai.com/api/docs/models/gpt-6-luna) | [Responses con Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), `store: false`. |
| DeepSeek | [`deepseek-flash`](https://api-docs.deepseek.com/quick_start/pricing) | [Chat Completions con JSON Output](https://api-docs.deepseek.com/guides/json_mode), modo de razonamiento desactivado. |

## Railway y TESTEANDO

1. En un despliegue futuro autorizado, aplicar `20261228100000_ia_whatsapp_byok` antes de arrancar el backend nuevo. La migración añade la configuración y permite Gemini en la tabla de consumo existente. No sobreescribe ajustes de WhatsApp ni reservas. Configurar `WHATSAPP_IA_CLAVE_MAESTRA` **solo en el servicio de la API de Railway**: un secreto de 32 bytes en hexadecimal, independiente de los secretos de WhatsApp. Generarlo con un gestor autorizado y conservar su respaldo allí. Cambiarlo sin recifrar las filas requiere volver a registrar y aprobar las claves.
2. Dejar `WHATSAPP_IA_DATOS_REALES=false`. En **Barberías → TESTEANDO → Datos → WhatsApp Business → Inteligencia artificial**, seleccionar Google Gemini y `gemini-3.5-flash-lite`. Registrar la clave que corresponde al proyecto de Google de TESTEANDO, elegir estilo y cupos y guardar. No crear una variable de entorno con esa clave.
3. Pulsar **Probar conexión**. La llamada envía un mensaje y catálogo ficticios fijos, sin usar el historial, nombre de la barbería, configuración de personalidad ni conversaciones de sus clientes. Consume el presupuesto de la barbería y está limitada a una prueba por minuto. «Verificada» confirma acceso al modelo; no certifica facturación ni condiciones de uso.
4. Antes de usar tráfico real, comprobar que el proyecto de Gemini tiene **Cloud Billing activo** y revisar los [términos vigentes](https://ai.google.dev/gemini-api/terms) y las condiciones de tratamiento. Google puede usar contenido del nivel gratuito para mejorar servicios y modelos; mantener ese proyecto en pruebas exclusivamente. Para OpenAI y DeepSeek, revisar los [controles de datos de OpenAI](https://developers.openai.com/api/docs/guides/your-data) y la [política de DeepSeek Open Platform](https://platform.deepseek.com/downloads/DeepSeek%20Open%20Platform%20Privacy%20Policy.html), respectivamente. `store: false` no equivale a retención cero.
5. Una vez aprobada la operación, el operador puede habilitar `WHATSAPP_IA_DATOS_REALES=true` en un cambio de infraestructura autorizado. El superadmin debe **Aprobar uso con clientes** para esa credencial y activar IA y la atención por chat. Sustituir la clave o cambiar de proveedor revoca la aprobación anterior. Para detener el uso, desactivar IA, retirar la aprobación, borrar la clave o deshabilitar el interruptor del entorno. Una llamada que ya salió al proveedor puede terminar.

## Conversaciones y datos

La IA interpreta incluso mensajes reconocibles como «Hola» o «servicios». Puede redactar la introducción de cortesía dentro de un vocabulario limitado; BarberHub compone y valida los precios, la duración, las citas y los horarios. El superadmin guarda nombre, saludo, estilo y un prompt personalizado por barbería. El prompt personalizado se envía minimizado como preferencia de cortesía, separado de las instrucciones base. El prompt base, las validaciones y las confirmaciones no son editables. La IA no usa herramientas externas ni tiene acceso a PostgreSQL. Una reprogramación conserva servicio, barbero, duración y precio de la cita; vuelve a verificar disponibilidad y titularidad. Una restricción de PostgreSQL protege contra solapamientos.

La memoria utiliza el estado existente por barbería, canal e interlocutor; conserva la selección reciente, no un historial de texto enviado al proveedor. La entrada se limita al fragmento del turno, opciones públicas, fecha/zona local, preferencias de estilo e índices de las últimas selecciones. No se envían identificadores de cliente o de reserva ni las citas recuperadas. Se filtran nombres de perfil conocidos, teléfonos, enlaces, correos y formatos comunes de documentos; el texto libre no se puede anonimizar completamente. No introducir datos personales ni secretos en el campo de personalidad.

| Conversación de prueba | Resultado esperado |
|---|---|
| `Hola` → `servicios` | La IA interpreta ambos turnos cuando está autorizada; el catálogo lo obtiene BarberHub. |
| `A cuánto un cortecito?` | Interpreta consulta de servicios y muestra precios reales. |
| `Me agendás un corte clásico con Alex mañana a las diez de la mañana?` | Interpreta servicio, barbero, fecha y hora; si hay turno, muestra la propuesta. Aún no crea una cita. |
| `Mejor a las diez y media, con el mismo` | Conserva la selección del contexto y vuelve a consultar disponibilidad. `Sí, confirmo` registra solo el turno que se mostró. |
| `No voy a poder ir; cancelame el corte de mañana a las diez y media` | Busca únicamente citas del remitente. Si identifica una, pide aprobación. `Sí, cancélala` aplica la cancelación después de volver a verificar titularidad. |
| `¿Me movés mi cita para mañana después de las tres?` | Si tiene varias citas, pide elegir cuál. Consulta turnos posteriores a la hora interpretada y muestra la propuesta antes de pedir confirmación. |
| `horarios` → número de servicio → número de barbero → `mañana` | Recorrido por reglas, disponible aun con el proveedor inaccesible. |

## Cupos y métricas

La migración `20261231100000_prompt_ia_superadmin` agrega únicamente una columna de texto con valor inicial vacío. Conserva credenciales cifradas, consentimientos, cuotas e historiales existentes. El cambio de roles y los nuevos ajustes en el JSON de WhatsApp no requieren otra migración.

Los límites diarios y mensuales se configuran en el panel y se calculan en UTC, sumando todas las llamadas contabilizadas de una barbería. Cero bloquea consumo. Se reserva cupo transaccional antes de cada llamada concurrente y se sustituye la estimación por el uso medido cuando el proveedor lo devuelve. Las llamadas sin medición conservan el cupo comprometido durante el periodo. El panel muestra contadores y códigos de error resumidos; la facturación real se consulta con el proveedor. Los límites no son una garantía del importe facturado.

`WHATSAPP_IA_MAX_ENTRADA`, `WHATSAPP_IA_MAX_SALIDA` y `WHATSAPP_IA_TIMEOUT_MS` limitan cada llamada. Solo se permite una consulta de IA por turno; una confirmación explícita no llama al proveedor. En timeouts, `429` y otros fallos de disponibilidad, hay una pausa por credencial y el bot continúa por reglas, sin reenviar a un proveedor o clave de respaldo. Credenciales AES-256-GCM ligadas a barbería, proveedor y modelo; el panel recibe solo estado. Los cambios dejan auditoría sin copiar claves ni prompts.

Verificación local: `pnpm --filter backend exec vitest run tests/unitarios/bot-whatsapp`. Para incluir las pruebas `whatsapp-local.test.ts` e `ia-whatsapp-local.test.ts`, usa una base desechable con nombre `barberhub_wa_test…` en `127.0.0.1`, aplica las migraciones con `DATABASE_URL` apuntando a ella y ejecuta Vitest con `BARBERHUB_TEST_DATABASE_URL` apuntando a la misma base. Los proveedores y Graph están simulados en esas pruebas: no usan claves ni conversaciones reales.
