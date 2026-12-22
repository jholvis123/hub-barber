# IA de WhatsApp: BYOK multiproveedor

La configuración vive en **Barbería → Datos → Chatbot e inteligencia artificial**. Solo `SUPERADMIN` puede guardar, probar, aprobar o eliminar credenciales. Una barbería puede guardar una credencial por proveedor y seleccionar una única conexión para WhatsApp. El modo **Sin IA** usa las reglas del mismo motor conversacional.

## Generar y configurar una credencial

1. Genera una credencial dedicada a esa barbería en el portal del proveedor.
2. Selecciona su tarjeta y un modelo admitido, guarda la conexión y pulsa **Probar conexión**. La verificación envía una petición ficticia de inferencia; puede consumir cuota o saldo. Verifica también el modelo después de cambiarlo.
3. Para WhatsApp, selecciona la conexión verificada. Revisa por separado la política aplicable a esa cuenta, modelo, región, plan y operadores; con `WHATSAPP_IA_DATOS_REALES=true`, aprueba el tratamiento explícitamente. El chatbot y el número también deben estar habilitados.
4. **Revocar uso con clientes** conserva la clave para pruebas ficticias. **Revocar conexión** desactiva la conexión en BarberHub, conserva el secreto cifrado y obliga a verificar de nuevo. **Eliminar credencial** borra esa copia; revoca o rota también la clave en el portal si debe dejar de funcionar fuera del sistema.

| Proveedor | Dónde crear la credencial | Modelos y protocolo |
|---|---|---|
| Google Gemini | [Google AI Studio → API keys](https://aistudio.google.com/api-keys). Asocia un proyecto y comprueba facturación y condiciones de uso de datos. | [`gemini-3.5-flash-lite`, `gemini-3.6-flash`](https://ai.google.dev/gemini-api/docs/models). `generateContent` y JSON Schema. [Precios y condiciones de datos por plan](https://ai.google.dev/gemini-api/docs/pricing). |
| OpenAI | [API keys del proyecto](https://platform.openai.com/api-keys). Usa una clave del proyecto con acceso a Responses. | [`gpt-6-luna`, `gpt-6.1-terra`](https://developers.openai.com/api/docs/models). Responses, JSON Schema estricto y `store: false`. [Uso y retención de datos](https://developers.openai.com/api/docs/guides/your-data). |
| Anthropic Claude | [Claude Console → API keys](https://platform.claude.com/settings/keys). Usa el workspace y la facturación correctos. | [`claude-haiku-5-5`, `claude-sonnet-5-6`](https://platform.claude.com/docs/en/about-claude/models/overview). Messages con [`output_config.format`](https://platform.claude.com/docs/en/build-with-claude/structured-outputs). |
| DeepSeek | [DeepSeek Platform → API Keys](https://platform.deepseek.com/api_keys). Comprueba el saldo. | [`deepseek-flash`, `deepseek-v4-pro`](https://api-docs.deepseek.com/quick_start/pricing). Chat Completions con `thinking: disabled` y JSON Object; validación estricta en BarberHub. |
| Groq Cloud | [Groq Console → API Keys](https://console.groq.com/keys). Comprueba el proyecto y sus [límites](https://console.groq.com/docs/rate-limits). | [`openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `qwen/qwen3.8-27b`](https://console.groq.com/docs/models) con [JSON Schema estricto](https://console.groq.com/docs/structured-outputs). Qwen figura como vista previa. No se adjuntan herramientas. |
| Cloudflare Workers AI | [Dashboard → Workers AI → Use REST API](https://developers.cloudflare.com/workers-ai/get-started/rest-api/). Copia **Account ID** y genera un **API Token** limitado a esa cuenta con `Workers AI - Read` y `Workers AI - Edit`, según la plantilla oficial. | [`@cf/meta/llama-3.1-8b-instruct`, `@cf/meta/llama-3.3-70b-instruct-fp8-fast`](https://developers.cloudflare.com/workers-ai/features/json-mode/). REST nativa. [Asignación gratuita](https://developers.cloudflare.com/workers-ai/platform/pricing/): 10.000 Neurons/día para Workers AI; no es una cantidad fija de mensajes por modelo. |
| OpenRouter | [Settings → API Keys](https://openrouter.ai/settings/keys). Usa una clave dedicada con límite de gasto y revisa [límites efectivos](https://openrouter.ai/docs/api/reference/limits). | [`openai/gpt-oss-20b`](https://openrouter.ai/openai/gpt-oss-20b) solo con **Groq**; [`z-ai/glm-5.3:free`](https://openrouter.ai/z-ai/glm-5.3:free) solo con **Decart FP4**, listado en el [catálogo público ZDR](https://openrouter.ai/api/v1/endpoints/zdr). Se exige ZDR, `data_collection: deny` y compatibilidad de parámetros; `allow_fallbacks: false`. Si no hay una ruta compatible, responde por reglas. [Selección de proveedor y privacidad](https://openrouter.ai/docs/guides/routing/provider-selection). |
| Ollama | El operador del backend habilita `WHATSAPP_IA_OLLAMA_ORIGEN` y configura un proxy privado que verifica un token distinto por barbería. `http://127.0.0.1:puerto` sirve para pruebas locales; usa HTTPS para un proxy remoto. El token lo emite ese proxy, no Ollama Cloud. | `qwen3:8b`, `llama3.1:8b`, `mistral:7b`, `gpt-oss:20b`. **Consultar modelos instalados** obtiene la intersección con [`/api/tags`](https://docs.ollama.com/api/tags), excluyendo destinos remotos. La [salida estructurada de Ollama Cloud no está soportada](https://docs.ollama.com/capabilities/structured-outputs). |

Los planes gratuitos tienen límites por cuenta y pueden cambiar. El catálogo reporta capacidades y tarifas publicadas donde se verificaron; la disponibilidad para una cuenta concreta se comprueba con **Probar conexión**. Para costo bajo, consulta Flash-Lite o Luna y compara las tarifas del plan. GPT-OSS 20B tiene el mayor rendimiento publicado entre los modelos Groq seleccionados. Para elegir por calidad en español boliviano, compara el mismo guion y mide validez, referencias y reservas; las fichas no atribuyen una superioridad conversacional que BarberHub no midió.

Antes de aprobar datos reales en OpenRouter, configura [**ZDR only**](https://openrouter.ai/docs/guides/features/zdr#allowing-or-excluding-safety-retention) en la cuenta o guardrail. `zdr: true` por solicitud respeta la preferencia de retención de seguridad de la cuenta; no reemplaza esa revisión. Revisa además las excepciones a la retención del servicio.

Para Ollama, habilita exclusivamente `/api/chat` y `/api/tags` en el proxy; exige autenticación, limita concurrencia y cierra la salida a Ollama Cloud. El sistema usa un origen fijo administrado en backend, rechaza redirecciones y nunca recibe una URL desde el panel. Cambiar el origen obliga a volver a guardar el token. No se instala un servidor Ollama en Railway.

## Arquitectura, contexto y métricas

- `catalogo-modelos-ia` admite solo pares proveedor/modelo declarados. `registro-adaptadores` selecciona el transporte apropiado. `IaPorBarberia` reserva cupo antes de llamar, comprueba la versión de configuración y nunca encadena otro proveedor. El mismo `ConversarWhatsapp` procesa WhatsApp, el simulador y la comparación, con casos de uso ficticios para esta última.
- Las credenciales reutilizan AES-256-GCM con ámbito por barbería y proveedor; Cloudflare incluye la cuenta y Ollama el origen administrado. El navegador solo recibe estados y metadatos. Al cambiar de modelo o reemplazar un secreto se reinician verificación y aprobación de esa conexión. Cambiar entre conexiones guardadas conserva ambos estados.
- La evidencia de nueve rechazos de producción fue aportada en la solicitud. No se abrieron registros de producción. El código medía todo el cuerpo (incluido JSON Schema y escapes), pero solo reducía los recuerdos. Ahora mide por separado instrucciones, personalidad, catálogo, historial, reserva, esquema y mensaje. Reduce recuerdos, personalidad y catálogo gradualmente, sin renumerar índices, y conserva instrucciones, mensaje, preferencias y estado. Los valores se expresan en **bytes**, usados como cota conservadora local; no son tokens facturados. Se toma también en cuenta el límite declarado del modelo. Si ni el mínimo entra, se responde por reglas sin solicitud externa.
- El máximo de **salida** se aplica a la generación JSON y es independiente del tamaño del mensaje final de WhatsApp. Un cierre por límite, filtro o JSON inválido no ejecuta operaciones. Las reservas siguen exigiendo disponibilidad vigente y confirmación explícita; si se repite la misma etapa de aclaración se ofrece atención humana o web.
- Diagnóstico muestra latencia por etapa y proveedor/modelo (p50/p95/p99 aproximados, solo donde hay muestras), tamaño de contexto, tokens informados, fallos y motivos de reglas. Los intentos sin uso medido pueden retener la reserva de tokens. La estimación monetaria se muestra cuando se dispone de una tarifa aplicable (OpenAI en BYOK); ni los tokens comprometidos ni el cupo gratuito son costos facturados. Los comparativos reportan además la latencia por petición HTTP.
- El comparador exige autorización de consumo por destino y solo admite datos ficticios. Cada sesión se separa por barbería, operador, proveedor y modelo; no envía a Meta ni crea citas reales.

## Migración y pruebas

La migración [`20270104100000_credenciales_ia_multiproveedor`](prisma/migraciones/20270104100000_credenciales_ia_multiproveedor/migration.sql) copia los cifrados existentes, sus verificaciones, aprobaciones y bloqueos a una tabla con clave compuesta. Conserva configuración, versión y totales históricos; al consumo anterior se le asigna **modelo histórico sin identificar**. El nuevo contador de éxitos confirmados por el servidor comienza desde la migración.

### Incidente HTTP 500 y actualización de Railway

El commit `e007402` llevaba 25 migraciones en `backend/prisma/migraciones`, la carpeta que lee `backend/prisma.config.ts`. La de BYOK estaba en `backend/prisma/migrations` y Prisma la ignoraba. El backend generaba el cliente nuevo, pero al ejecutar el GET de IA le faltaba `credenciales_ia_whatsapp` (`P2021`). Se reprodujo que Prisma imprime «25 migrations found in prisma/migrations» y «No pending migrations to apply» aun con `migrations.path` personalizado. El commit `a333592` trasladó el mismo SQL a la carpeta correcta; desde ese commit el historial incluye la migración 26. La configuración ahora falla al detectar SQL de migración en la carpeta incorrecta.

1. Confirma en Railway el SHA del servicio backend y que el artefacto contenga la migración en `backend/prisma/migraciones`. Verifica el respaldo restaurable y comprueba `pnpm --filter backend exec prisma migrate status` contra la base objetivo autorizada. Con el historial de 25, el artefacto corregido debe identificar la migración pendiente.
2. Coordina una ventana sin escritores de la versión anterior: la migración copia y después retira las columnas antiguas de credenciales, en una misma transacción. En una actualización autorizada, el build regenera Prisma Client (`pnpm --filter backend db:generar`) y `start:railway` ejecuta `prisma migrate deploy` antes de iniciar Fastify. Conserva `WHATSAPP_IA_CLAVE_MAESTRA` sin cambios.
3. Confirma que el arranque detecte la migración 26 y aplique las pendientes (el historial actual tiene 27 migraciones). Verifica `/salud` y que un superadmin obtenga HTTP 200 en `GET /api/admin/barberias/:barberiaId/whatsapp/ia`. Comprueba proveedor, modelo y estado de verificación. Si sigue fallando, correlaciona `X-Request-ID` con el registro interno y revisa la base y esquema del proceso que atendió el GET antes de intervenir. No marcar una migración como aplicada para silenciar el fallo.

La regresión contra una base local **nueva y vacía**, `barberhub_wa_test_ia_migracion_…`, comprueba el 500 con las 25 migraciones y el HTTP 200 después de ejecutar la configuración canónica de Prisma. Incluye datos antiguos ficticios de Gemini, OpenAI y DeepSeek, y verifica la conservación de cifrados, estados y consumo.

```sh
BARBERHUB_TEST_IA_MIGRACION_DATABASE_URL=postgresql://postgres@127.0.0.1:55489/barberhub_wa_test_ia_migracion_local \
  pnpm --filter backend exec vitest run tests/integracion/migracion-ia-whatsapp-local.test.ts
```

### Pruebas de proveedores y panel

Las pruebas locales simulan respuestas de los ocho adaptadores, credencial inválida, saldo, cuota, HTTP 429, timeout y respuestas incompletas. La integración con PostgreSQL cubre cambios de proveedor, concurrencia, aislamiento de credenciales y memoria, webhook firmado, diagnóstico y ausencia de citas reales en el simulador. No se usaron credenciales reales ni se midió la latencia de proveedores externos.

Compilaron backend, panel y web. Pasaron 332 pruebas de backend, 22 de panel y 28 de web. Las nueve pruebas que requieren credenciales reales se omitieron. En la ejecución sin exclusiones, la suite de ubicación reprodujo un bloqueo de archivo `EBUSY` de Windows y se excluyó de la ejecución final de backend. El panel compilado se comprobó en Chromium a 390 y 1366 px con una API ficticia: tarjetas y logotipos, navegación, consentimiento y comparación simultánea de tres modelos.

Para autorizar una prueba real, define `BARBERHUB_TEST_IA_REAL=1` y `BARBERHUB_TEST_<PROVEEDOR>_API_KEY` en el entorno del proceso. Para Workers AI agrega `BARBERHUB_TEST_CLOUDFLARE_ACCOUNT_ID`; para Ollama, `BARBERHUB_TEST_OLLAMA_ORIGEN`. Usa credenciales separadas para pruebas, sin datos reales:

```sh
pnpm --filter backend exec vitest run tests/integracion/ia-multiproveedor-real.test.ts
```

La prueba usa un catálogo y dos mensajes ficticios, sin PostgreSQL ni WhatsApp. Imprime modelo, validación, tiempos y tokens informados; no imprime secretos ni cuerpos del proveedor. La suite específica de Gemini sigue disponible en `tests/integracion/gemini-conversacion-ficticia.test.ts`.

Los logotipos del panel se sirven como archivos locales; fuentes: Simple Icons 16.41.0 y SVGL (OpenAI y Groq). Las marcas pertenecen a sus respectivos titulares.

### Selección para WhatsApp y origen del consumo

La tarjeta que se administra es una selección del panel. Verificarla o simular con ella no cambia WhatsApp. **Seleccionar para WhatsApp** guarda explícitamente el proveedor y el modelo verificado. **Guardar ajustes** solo escribe la sección editada (personalidad, memoria o límites). Cambiar el modelo de una conexión requiere verificarlo y seleccionarlo de nuevo; mientras tanto, si la conexión ya no coincide con la selección activa, el motor responde por reglas. La aprobación para datos reales sigue siendo independiente.

La migración `20270105100000_seleccion_y_consumo_ia_whatsapp` copia el modelo previamente seleccionado desde la credencial correspondiente y conserva los totales históricos bajo **Histórico sin origen**. En adelante el consumo distingue pruebas de conexión, simulaciones y WhatsApp real. Los tres orígenes siguen sujetos a los mismos cupos de la barbería. La **última respuesta por WhatsApp** se actualiza solo al confirmar el envío, sea con IA o por reglas; el historial anterior a esta migración no contiene el orden exacto de entrega.

La personalidad admite hasta 1.000 caracteres y el prompt personalizado hasta 2.000. Durante la inferencia, ambos son datos de estilo no confiables y se compactan para el tamaño de la petición. El prompt base de seguridad, el esquema de salida y el mensaje actual se conservan. Si lo imprescindible supera el presupuesto, se atiende por reglas locales.
