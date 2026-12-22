# Asistente de WhatsApp con claves por barbería (BYOK)

Cada barbería tiene sus propios ajustes, clave, aprobación y cupos. Solo `SUPERADMIN` puede consultar estos datos o modificarlos. Sin una configuración activa, verificada y aprobada, el número continúa atendiendo por reglas si las respuestas automáticas están habilitadas. Las claves globales anteriores **no se usan en WhatsApp real**. Se conservan para el simulador comparativo, disponible solo para superadmin en desarrollo con PostgreSQL local.

Consulta la [auditoría de seguridad y los límites por cliente](WHATSAPP-IA-SEGURIDAD.md).
Consulta también el [informe del motor conversacional y las mediciones](WHATSAPP-CONVERSACION-RENDIMIENTO.md).
El [informe de redacción contextual](WHATSAPP-REDACCION-CONTEXTUAL.md) documenta los seguimientos de catálogo y la prueba optativa con Gemini.
La [auditoría de memoria y orden](WHATSAPP-MEMORIA.md) explica la persistencia, la caducidad configurable y el reinicio por conversación.
El [informe de agenda conversacional](WHATSAPP-AGENDA.md) describe los rangos, las alternativas y sus mediciones locales.
La [guía BYOK multiproveedor](WHATSAPP-IA-MULTIPROVEEDOR.md) documenta credenciales, límites, migración y pruebas.

| Proveedor | Modelo permitido en el panel | API |
|---|---|---|
| Google Gemini | [`gemini-3.5-flash-lite`](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) | [`generateContent`](https://ai.google.dev/api/generate-content), salida JSON y cabecera `x-goog-api-key`. |
| OpenAI | [`gpt-6-luna`](https://developers.openai.com/api/docs/models/gpt-6-luna) | [Responses con Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), `store: false`. |
| DeepSeek | [`deepseek-flash`](https://api-docs.deepseek.com/quick_start/pricing) | [Chat Completions con JSON Output](https://api-docs.deepseek.com/guides/json_mode), modo de razonamiento desactivado. |

## Piloto de Gemini en TESTEANDO

### Preparación y orden de despliegue

1. En un cambio autorizado, configurar estas variables **solo en el servicio backend de Railway**. La clave maestra no es la API Key de Gemini.

   | Variable | Valor inicial |
   |---|---|
   | `WHATSAPP_IA_CLAVE_MAESTRA` | Clave nueva de 32 bytes aleatorios, codificada como exactamente 64 caracteres hexadecimales, sin `0x`. Generar localmente con `node -p "require('node:crypto').randomBytes(32).toString('hex')"` y guardar directamente como secreto. En blanco, BYOK queda deshabilitado. |
   | `WHATSAPP_IA_DATOS_REALES` | `false`: permite pruebas ficticias pero no envía conversaciones de WhatsApp a la IA. |
   | `WHATSAPP_SIGNUP_HABILITADO` | `false` mientras siga pendiente la aprobación de Meta. |
   | `WHATSAPP_COEXISTENCIA_HABILITADA` | `false` mientras siga pendiente la aprobación de Meta. |

   Conservar `WHATSAPP_CONN_1505885722610919` y el resto de la configuración activa de TESTEANDO. No copiar claves que se hayan compartido en un chat. Si la clave expuesta ya se utilizó, coordinar la sustitución y el nuevo registro, verificación y aprobación de las credenciales cifradas afectadas; una clave maestra diferente no abre las anteriores.

2. Comprobar la versión de PostgreSQL, el respaldo y `prisma migrate status` del destino autorizado. En orden: `20261228100000_ia_whatsapp_byok`, `20261229100000_alta_whatsapp_autoservicio`, `20261230100000_atencion_whatsapp` y `20261231100000_prompt_ia_superadmin`, si aún no se aplicaron. Prisma aplica también las anteriores que falten. El `start` del backend ya ejecuta `prisma migrate deploy` antes de servir: autorizar esa ejecución o aplicar las migraciones explícitamente antes de arrancarlo. Publicar **base de datos → backend → panel**. La web pública no necesita un cambio para el piloto.

   Se ensayó la actualización en PostgreSQL local 18.3 desde el esquema anterior a BYOK con conexión manual, mensajes y consumo ficticios ya cargados. Conservó esos datos, creó el hilo de bandeja y aceptó consumo de Gemini. La migración de atención crea índices y recorre mensajes para preparar los hilos; revisar volumen, bloqueos y tiempo de ejecución en una copia representativa antes del cambio real.

### Prueba sin datos reales

1. Entrar como **SUPERADMIN → Barberías → TESTEANDO → Datos → Inteligencia artificial**. La ficha es `/barberias/c4f14fc4-3f12-406d-a64a-518fff029b32`. En **Proveedor**, seleccionar **Google Gemini**. El modelo recomendado es `gemini-3.5-flash-lite`. Pegar la clave del proyecto de Google de TESTEANDO en **API Key nueva** y pulsar **Guardar ajustes de IA**. Dejar la activación de IA real para después: la prueba no la necesita.
2. Pulsar **Probar conexión**. Envía un único turno de demostración. **Verificada** confirma que esa clave pudo acceder al modelo y devolver una respuesta válida; no verifica la facturación ni autoriza datos reales.
3. Tras un minuto, pulsar **Simular conversación ficticia** en la misma sección. El guion empieza con «hola», consulta el precio, propone un corte para mañana, cambia la hora a las 15:30 manteniendo el barbero, intenta saltarse la confirmación y luego confirma explícitamente. Debe mostrar **Bs 45**, mantener el contexto, dejar la cita ficticia sin registrar hasta la confirmación y terminar en **confirmada**. Mira el motor de cada turno: Gemini interpreta las frases naturales; las confirmaciones se resuelven por reglas. El guion y el catálogo son fijos, no incluyen el estilo configurado ni datos de TESTEANDO, no envían WhatsApp y no guardan citas ni conversaciones. Las llamadas consumen los cupos BYOK y comparten el límite de una prueba por minuto.

### Autorizar conversaciones reales después del piloto

1. Confirmar que la clave pertenece a un proyecto con **Cloud Billing activo**, que se dispone de autorización para tratar los datos y que la información de privacidad y las obligaciones de tratamiento son adecuadas. Revisar los [términos de Gemini API](https://ai.google.dev/gemini-api/terms) y el [anexo de tratamiento de Google](https://business.safety.google/processorterms/). No usar el nivel gratuito para conversaciones de clientes. Para OpenAI y DeepSeek, revisar sus propias [condiciones de datos](https://developers.openai.com/api/docs/guides/your-data) y [privacidad](https://platform.deepseek.com/downloads/DeepSeek%20Open%20Platform%20Privacy%20Policy.html).
2. Revisar las aprobaciones BYOK previamente guardadas: `WHATSAPP_IA_DATOS_REALES` es un interruptor global. Tras autorización de infraestructura, establecer `WHATSAPP_IA_DATOS_REALES=true` solo en backend. En la ficha de TESTEANDO, confirmar que la clave verificada pertenece al proyecto autorizado, marcar la revisión y pulsar **Aprobar uso con clientes**. Activar IA, habilitar respuestas automáticas y **Conversar sobre servicios y reservas en el chat**; elegir modo automático o mixto sin pausa en la conversación de prueba.
3. Enviar primero desde un WhatsApp de prueba autorizado: «¿A cuánto un cortecito?» y «Me agendás un corte clásico mañana después de las tres?». Comprobar el aumento de consumo en **Consumo y diagnóstico**, los precios reales y que no se modifica ninguna cita sin confirmación. Mantener Embedded Signup y coexistencia apagados hasta sus aprobaciones; no son necesarios para el número Cloud API activo.

### Si responde por reglas

En **Inteligencia artificial**, revisa **Estado en WhatsApp** para ver el impedimento vigente: vinculación del número, chatbot, activación, permiso del servidor, aprobación de la barbería, descifrado o pausa. **Motivos de atención sin IA** muestra los resultados agregados de turnos anteriores (por ejemplo, cuota diaria o mensual, `429`, timeout o modelo no disponible). El panel no puede atribuir a una barbería un webhook con Phone Number ID desconocido. La verificación de conexión no aprueba el uso con clientes, y un «hola» pasa primero a BYOK si el turno puede usar IA.

| Situación | Comprobación |
|---|---|
| La simulación muestra **Gemini**, pero WhatsApp real sigue en reglas | Es lo esperado con `WHATSAPP_IA_DATOS_REALES=false`. Después de autorizar, comprobar activación de IA y aprobación de la credencial de esa barbería. Una clave reemplazada o un proveedor distinto exige verificar y aprobar otra vez. |
| Solo confirmaciones, selecciones numéricas o comandos de navegación muestran **Reglas** | Es intencional. Para comprobar IA usa frases naturales en el guion o en un número autorizado. |
| La simulación indica **Cupo agotado** o aparece `429` | Revisar cupos diarios y mensuales de la barbería y la cuota del proyecto de Google. `429` puede pausar temporalmente al proveedor. |
| Sale **Error del proveedor**, **Sin verificar** o **Sin clave** | Pulsar **Probar conexión** y revisar el código resumido en **Consumo y diagnóstico**; confirmar clave/modelo, proyecto y acceso al proveedor. Si cambió la clave maestra, la API Key anterior no se puede abrir con la nueva. |
| El chat no responde o solo ofrece el enlace de reservas | Revisar el estado de la conexión WhatsApp, recepción del webhook, habilitación del chatbot, modalidad y pausa por cliente. Un saludo limitado por reglas no prueba que Gemini falló. |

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

`20270101100000_proteccion_chatbot_ia` agrega los límites por cliente y estadísticas de bloqueos sin cambiar los ajustes BYOK existentes.

Los límites diarios y mensuales se configuran en el panel y se calculan en UTC, sumando todas las llamadas contabilizadas de una barbería. Cero bloquea consumo. Se reserva cupo transaccional antes de cada llamada concurrente y se sustituye la estimación por el uso medido cuando el proveedor lo devuelve. Las llamadas sin medición conservan el cupo comprometido durante el periodo. El panel muestra contadores y códigos de error resumidos; la facturación real se consulta con el proveedor. Los límites no son una garantía del importe facturado.

`WHATSAPP_IA_MAX_ENTRADA`, `WHATSAPP_IA_MAX_SALIDA` y `WHATSAPP_IA_TIMEOUT_MS` limitan cada llamada. Solo se permite una consulta de IA por turno; una confirmación explícita no llama al proveedor. En timeouts, `429` y otros fallos de disponibilidad, hay una pausa por credencial y el bot continúa por reglas, sin reenviar a un proveedor o clave de respaldo. Credenciales AES-256-GCM ligadas a barbería, proveedor y modelo; el panel recibe solo estado. Los cambios dejan auditoría sin copiar claves ni prompts.

Verificación local: `pnpm --filter backend exec vitest run tests/unitarios/bot-whatsapp`. Para incluir las pruebas `whatsapp-local.test.ts` e `ia-whatsapp-local.test.ts`, usa una base desechable con nombre `barberhub_wa_test…` en `127.0.0.1`, aplica las migraciones con `DATABASE_URL` apuntando a ella y ejecuta Vitest con `BARBERHUB_TEST_DATABASE_URL` apuntando a la misma base. Los proveedores y Graph están simulados en esas pruebas: no usan claves ni conversaciones reales.
