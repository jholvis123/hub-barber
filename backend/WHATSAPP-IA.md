# Interpretación natural para WhatsApp

El motor predeterminado es `reglas`. Para habilitar un proveedor por defecto en el backend, configura `WHATSAPP_IA_PROVEEDOR=deepseek` u `openai`. El simulador puede seleccionar otro motor sin cambiar el bot real ni mezclar sus conversaciones.

| Proveedor | Modelo predeterminado | Credencial del servidor | API |
|---|---|---|---|
| DeepSeek | `deepseek-flash` (`WHATSAPP_IA_DEEPSEEK_MODELO`) | `DEEPSEEK_API_KEY` | [Chat Completions con JSON Output](https://api-docs.deepseek.com/guides/json_mode), modo de razonamiento desactivado. |
| OpenAI | [`gpt-6-luna`](https://developers.openai.com/api/docs/models/gpt-6-luna) (`WHATSAPP_IA_OPENAI_MODELO`) | `OPENAI_API_KEY` | [Responses con Structured Outputs](https://developers.openai.com/api/docs/guides/structured-outputs), `store: false`. |

Las claves se leen en el servidor. No se devuelven en la API del panel. Los adaptadores no tienen herramientas, SQL, acceso a persistencia ni capacidad para escribir reservas. El caso de uso valida sus referencias contra el catálogo activo de esa barbería; calcula horarios con la disponibilidad real y solo confirma acciones mediante respuestas afirmativas **posteriores** a mostrar el detalle al cliente.

La memoria usa el registro de conversación existente, separado por barbería, canal e interlocutor. Conserva el paso y las últimas selecciones, sin añadir un historial de texto para enviar al proveedor. Se comparte únicamente el turno acotado, nombres públicos de opciones necesarias, fecha local, zona y referencias posicionales a selecciones anteriores. Se filtran datos comunes como teléfonos, correos, enlaces y cadenas largas; los mensajes que mencionan credenciales no se envían. No se incluyen teléfonos de la ficha, perfiles privados, IDs de clientes/reservas ni registros de la base. La filtración por patrones no garantiza anonimizar cualquier dato libre escrito por el usuario. `store: false` desactiva el almacenamiento del objeto Response en OpenAI; no implica retención cero de la cuenta.

## Uso y prueba local

1. Aplica la migración `20261222100000_ia_whatsapp` **solo a PostgreSQL local de desarrollo** y ejecuta `pnpm --filter backend db:generar`. Reinicia el backend con la configuración local.
2. En **Ajustes → WhatsApp Business**, guarda el chatbot activado y selecciona **Reglas programadas**, **DeepSeek** u **OpenAI** en el simulador. Cambiar de motor abre otra conversación. Sin credencial, si falla el proveedor o se agota el cupo, la interfaz indica que se usaron reglas.
3. Compara primero sin hacer confirmaciones si quieres conservar los mismos horarios para cada motor.

| Conversación de prueba | Resultado esperado |
|---|---|
| `Hola` → `servicios` | El saludo y el catálogo se resuelven localmente, sin tokens de IA. |
| `A cuánto un cortecito?` | Interpreta consulta de servicios y muestra precios reales. |
| `Me agendás un corte clásico con Alex mañana a las diez de la mañana?` | Interpreta servicio, barbero, fecha y hora; si hay turno, muestra la propuesta. Aún no crea una cita. |
| `Mejor a las diez y media, con el mismo` | Conserva la selección del contexto y vuelve a consultar disponibilidad. `Sí, confirmo` registra solo el turno que se mostró. |
| `No voy a poder ir; cancelame el corte de mañana a las diez y media` | Busca únicamente citas del remitente. Si identifica una, pide aprobación. `Sí, cancélala` aplica la cancelación después de volver a verificar titularidad. |
| `horarios` → número de servicio → número de barbero → `mañana` | Recorrido por reglas, disponible aun con el proveedor inaccesible. |

## Cupos y métricas

`WHATSAPP_IA_SOLICITUDES_DIA` y `WHATSAPP_IA_TOKENS_DIA` se aplican **por barbería y por día UTC**, sumando ambos proveedores y el simulador. Un valor de cero deshabilita las llamadas. `WHATSAPP_IA_MAX_ENTRADA`, `WHATSAPP_IA_MAX_SALIDA` y `WHATSAPP_IA_TIMEOUT_MS` limitan por llamada. La entrada se controla con una estimación conservadora por bytes del payload; la medición de uso viene del proveedor. Se retiene cupo antes de cada solicitud para que dos conversaciones concurrentes no admitan simultáneamente el mismo presupuesto. En fallos sin datos de uso se conserva la reserva hasta el día siguiente. Los costos son estimaciones en USD de uso medido; las tarifas configurables en `.env.example` no descuentan caché ni franjas horarias.

Pruebas: `pnpm --filter backend exec vitest run tests/unitarios/bot-whatsapp`. `tests/integracion/whatsapp-local.test.ts` usa una base desechable local y **simula ambos proveedores HTTP** para verificar asignación de motores, fallback, métricas y ausencia de envíos reales de WhatsApp.
