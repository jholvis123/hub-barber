# Conversación y rendimiento de WhatsApp

## Causas y cambios

| Causa observada | Cambio |
|---|---|
| Una intención bien clasificada reutilizaba el menú numerado de las reglas. Una intención desconocida podía dejar al cliente en la bienvenida y perder el paso anterior. | El motor presenta catálogo, horarios, recomendaciones y selección con frases cortas. Pide una aclaración en el paso actual. El menú y la numeración se ofrecen si el cliente los pide. |
| El contexto mezclaba el estado de la reserva y recuerdos anteriores sin explicar qué opciones acababa de ver el cliente. | Se separan borrador, memoria de selección e historial semántico. El proveedor recibe referencias cortas y las opciones visibles, sin copiar el historial literal. Una fecha o un barbero nuevo invalida la propuesta anterior. |
| La recuperación del catálogo público completo se repetía aunque no cambiara; antes del envío se repetía además una resolución de conexión que la bandeja ya comprueba. | La caché del chat se identifica por barbería, slug y revisión leída de PostgreSQL en la resolución inicial. Los cambios en ficha, servicios, precios, barberos y asignaciones incrementan la revisión en la misma transacción. Cada instancia ve el cambio en su próxima lectura. Se reutiliza la comprobación de conexión de la bandeja. Las agendas y su disponibilidad quedan fuera de la caché. |
| El estado y el consumo de IA no explicaban qué parte del turno demoraba. | Se miden recepción, espera dentro del lote, duración acumulada de consultas PostgreSQL, proveedor, HTTP a WhatsApp, motor, procesamiento local y turno completo. Las respuestas enviadas se cuentan por reglas o proveedor y modelo efectivos. |

La interpretación estructurada puede sugerir un servicio del catálogo, pero el servidor compone el precio, valida el horario y decide si hay una acción permitida. El servidor vuelve a consultar disponibilidad al elegir un horario mostrado y valida de nuevo al crear o mover una cita. La confirmación explícita no consulta un proveedor. El límite y la aprobación BYOK siguen vigentes; cuando el cupo impide responder, el aviso no cambia el borrador, porque puede ser silenciado para evitar bucles. Una solicitud de atención humana conserva el contexto y queda en la bandeja.

## Medición local

Comparación con la compilación anterior: 120 conversaciones del mismo guion por versión, cuatro llamadas simuladas por conversación, ocho calentamientos y un doble de Gemini con una espera programada de 12 ms por llamada. Sin Meta, Internet ni datos reales.

| Métrica | Antes | Después |
|---|---:|---:|
| Llamadas al modelo | 480 | 480 |
| Cuerpo HTTP total, bytes | 2.041.800 | 1.707.840 |
| Tokens informados por el doble | 64.800 | 64.800 |
| p50 de la conversación, ms | 62,23 | 62,38 |
| p95, ms | 63,81 | 63,71 |
| p99, ms | 64,69 | 64,77 |

La carga HTTP bajó **16,4 %**. El doble informa un consumo fijo; los bytes no equivalen a tokens facturados. Las diferencias de latencia de ese ensayo no muestran una mejora material.

En otro ensayo de 120 lecturas alternadas, con PostgreSQL local, 24 servicios, 12 barberos y 288 asignaciones, la consulta completa del catálogo midió **2,28 / 2,84 / 3,18 ms** (p50/p95/p99). Una lectura de revisión más caché caliente midió **0,40 / 0,92 / 1,49 ms**, con una única carga completa desde el calentamiento. En WhatsApp la revisión forma parte de la consulta al directorio que ya se hace para resolver la barbería.

El panel muestra promedios y percentiles de histogramas por barbería y fecha UTC. Los percentiles son cotas por rangos, no tiempos exactos; `> 60.000` indica el rango de desbordamiento. PostgreSQL suma las consultas aunque se solapen; el procesamiento local resta la unión de esperas medidas. El motor incluye sus dependencias. La espera en cola se refiere al lote del webhook, no al tiempo que Meta tardó en entregarlo ni a una cola de trabajos. El total termina antes de escribir el agregado de medición.

No se ajustaron los timeouts ni se añadieron reintentos. Los adaptadores siguen usando `fetch` y su pool HTTP del proceso. El objetivo de 1–3 segundos necesita medirse con tráfico autorizado; la prueba ficticia no permite identificar el cuello de botella de producción.

## Simulador y pruebas

En **Superadmin → WhatsApp → Inteligencia artificial**, el chat ficticio acepta un mensaje por turno y conserva hasta 16 turnos por sesión. El estado de prueba se identifica por barbería, operador y sesión, y caduca tras 30 minutos de inactividad. Usa catálogo, citas y disponibilidad inventados; los mensajes no se guardan literalmente, las citas simuladas no se escriben en la tabla de reservas y el canal de WhatsApp no se invoca. Utiliza el proveedor verificado y los cupos de la barbería sin aprobar por ello datos reales. El guion fijo sigue disponible.

Las pruebas cubren saludos, precios, recomendaciones, cambio de barbero y día, «con el primero», «sí, a esa hora nomás», aclaración tras fallo del proveedor, derivación a una persona, confirmación explícita, métricas del webhook y cambios de catálogo desde una segunda conexión PostgreSQL. La migración `20270102100000_conversacion_whatsapp` se ensayó en una base desechable.
