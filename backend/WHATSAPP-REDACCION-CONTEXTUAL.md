# Redacción contextual de WhatsApp

## Causa raíz

El webhook deduplicaba el mensaje y `AtenderMensajeEntrante` lo entregaba a `ConversarWhatsapp`. El adaptador BYOK interpretaba la intención y podía devolver `introduccion`. Esa introducción solo se usaba si pasaba un filtro de cortesías; el cuerpo siempre se volvía a construir con `responderServicios` u otra rama de reglas. Las preguntas de seguimiento que el modelo clasificaba como `servicios` acababan, por diseño, en la misma lista.

El modelo recibía los pasos del flujo y algunos índices, pero no un registro de qué respuesta de catálogo se había dado, qué opciones se habían mostrado ni a cuál se refería el cliente. Esto explica la repetición en el código auditado; no se inspeccionó el despliegue de TESTEANDO.

## Cambio

- Un solo JSON puede traer intención, entidades y redacción. El modelo distingue catálogo, otras opciones, precio, precio menor, comparación, servicio específico y recomendación. Las acciones se derivan de la intención dentro del caso de uso; ninguna orden escrita en la respuesta puede convertirse en una operación.
- El último intercambio relevante se conserva como intención, hecho comunicado, referencias a servicios mostrados y presupuesto si el cliente lo escribió. No se guarda el texto literal del intercambio. Los índices se vuelven a calcular contra el catálogo de la barbería de ese turno. El modelo recibe precios verificados cuando el catálogo está habilitado.
- El servidor calcula primero el hecho: por ejemplo, que el único servicio ya se mostró, que no existe un precio menor o cuáles son los dos precios comparables. Después valida que la redacción candidata corresponda a ese hecho. El modelo redacta la frase; los nombres, montos y demás datos salen del servidor mediante `{{dato}}`. Si la redacción no es admisible, se usa una respuesta local con el mismo hecho, no la lista general.
- Horarios, cambios y reservas siguen usando los casos de uso vigentes. En consultas dinámicas, el modelo puede redactar el encuadre y el motor inserta el resultado recién validado, sin otra llamada. Las mutaciones y las confirmaciones siguen bajo control exclusivo del servidor. Los límites, la minimización y la autorización BYOK siguen vigentes.

## Evidencia y consumo

- La prueba local cubre cuatro significados en un catálogo de un solo servicio y falla si se repite el cuerpo. También comprueba comparación de precios, presupuesto, un servicio inexistente y cambio de fecha durante una reserva pendiente. Un borrador con precio inventado o confirmación no autorizada no se envía.
- Una integración compara el texto del **webhook firmado** con el del **simulador interactivo** usando el mismo adaptador, motor y hechos equivalentes. Verifica tanto la frase escrita por el modelo como la respuesta de seguimiento sin repetir la ficha.
- En un guion de cuatro turnos con un doble HTTP de Gemini hubo **4 llamadas, 4 redacciones admitidas y 4 respuestas distintas**. Los cuerpos midieron **4.752, 4.919, 4.976 y 5.013 bytes**, con un máximo de **192 tokens de salida configurado**. Los bytes y el máximo no representan consumo real. Siguen disponibles las mediciones de recepción, PostgreSQL, espera del lote, proveedor, procesamiento y envío; el ensayo no mide latencia de Gemini real.
- La [prueba optativa contra Gemini](tests/integracion/gemini-conversacion-ficticia.test.ts) usa el adaptador real y un simulador sin base de datos ni WhatsApp; registra latencia y tokens informados sin guardar prompts o claves. No se ejecutó la llamada real: el entorno local no tenía una credencial de prueba autorizada. Con `BARBERHUB_TEST_GEMINI_API_KEY` inyectada localmente, la suite es `pnpm --filter backend exec vitest run tests/integracion/gemini-conversacion-ficticia.test.ts`.
