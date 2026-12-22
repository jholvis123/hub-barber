# Variables de entorno de BarberHub

La API valida el entorno al arrancar en [`entorno.ts`](src/infrastructure/configuracion/entorno.ts). Este inventario distingue configuración del backend, variables públicas de compilación y entradas del Worker. Para activar IA, sigue [la guía BYOK](WHATSAPP-IA.md); para altas oficiales, [la guía de WhatsApp](WHATSAPP-EMBEDDED-SIGNUP.md).

## Desarrollo local

1. Completa `backend/.env` con una `DATABASE_URL` de PostgreSQL **local**, `URL_FRONTEND=http://localhost:5173`, `URL_PANEL_ADMIN=http://localhost:5174` y un `SECRETO_ENLACES` aleatorio. Usa Node.js 22 o superior y la versión de pnpm del repositorio. Vite reenvía `/api` y `/archivos` al puerto `3000`: si cambias el puerto, actualiza los proxies locales de los dos paquetes.
2. Para iniciar desde una base local preparada: `pnpm --filter backend db:generar`, `pnpm --filter backend exec prisma migrate deploy` y `pnpm --filter backend dev`. Arranca `pnpm --filter frontend dev` y `pnpm --filter admin dev` en terminales separadas. `db:semilla` escribe en la base seleccionada y no es necesaria para arrancar.
3. Mantén `WHATSAPP_IA_DATOS_REALES=false`, `WHATSAPP_SIGNUP_HABILITADO=false` y `WHATSAPP_COEXISTENCIA_HABILITADA=false`. Para probar BYOK, genera una clave maestra nueva y configura la API Key de prueba desde el panel. Utiliza **Probar conexión** y **Simular conversación ficticia**, que no envían WhatsApp ni guardan citas.
4. Para pruebas automatizadas con PostgreSQL usa `BARBERHUB_TEST_DATABASE_URL` de una base desechable. Pasa esa misma URL como `DATABASE_URL` exclusivamente en el comando de migración de la prueba. Las variables de proceso tienen prioridad sobre `.env`: revisa el destino antes de migrar, sembrar o crear un administrador.

## Producción: Railway y Cloudflare Pages

1. **Railway, servicio backend**: configura `NODE_ENV=production`, `DATABASE_URL`, `URL_FRONTEND`, `URL_PANEL_ADMIN`, `SECRETO_ENLACES`, `WHATSAPP_APP_SECRET` y `WHATSAPP_TOKEN_VERIFICACION`. Conserva `HOST=0.0.0.0`, permite que Railway inyecte `PORT` y deja `PERMITIR_WHATSAPP_SIMULADO=false`. Configura `CONFIAR_PROXY` únicamente con una cadena de proxies confiable.
2. Conserva la conexión existente de TESTEANDO. Si usa un token manual por entorno, la variable corta es `WHATSAPP_CONN_1505885722610919`; si usa un token cifrado en PostgreSQL, no necesita esa variable. No traslades `WHATSAPP_TOKEN` a esa variable ni reasignes la conexión. Mantén las tres banderas del piloto en `false` hasta sus autorizaciones independientes.
3. En un cambio aprobado: verifica respaldo y `prisma migrate status`. La compilación de Railway genera Prisma; **el comando de arranque ejecuta `prisma migrate deploy` antes de iniciar la API**. Verifica `/salud` y luego publica web y panel. Ambos Workers de Cloudflare Pages necesitan `BACKEND_URL`, con el mismo origen del backend; no llevan credenciales de la API.
4. Prisma aplica solo las migraciones que no consten en `_prisma_migrations`. Revisa especialmente `20261228100000_ia_whatsapp_byok`, `20261229100000_alta_whatsapp_autoservicio`, `20261230100000_atencion_whatsapp` y `20261231100000_prompt_ia_superadmin`. Una base nueva aplica también las anteriores y requiere la extensión `btree_gist`. La migración de atención recorre mensajes existentes para crear hilos: mide su comportamiento en una copia representativa antes de un cambio real. `pg-boss` necesita crear o actualizar su esquema `cola` al iniciar.

## Inventario exacto

**API** = `backend/.env` en local; servicio backend de Railway en producción. «Opcional» significa que hay un valor predeterminado o que solo hace falta para la función indicada. En banderas usa las cadenas `true` y `false`.

### Arranque, red y archivos

| Variable | Finalidad | Obligatoria | Formato / predeterminado | Servicio |
|---|---|---|---|---|
| `DATABASE_URL` | Prisma, reservas, configuración, cola | Sí | URI `postgresql://…`; sin valor por defecto | API |
| `URL_FRONTEND` | Origen permitido y enlaces públicos | Sí | URL de la web, HTTPS en producción | API |
| `URL_PANEL_ADMIN` | Origen del panel, cookies y mutaciones administrativas | Sí en producción operativa | URL; `http://localhost:5174` en local | API |
| `SECRETO_ENLACES` | Firma de enlaces y otros códigos del backend | Sí | Secreto aleatorio de ≥32 caracteres | API |
| `NODE_ENV` | Modo y controles de producción | Sí en Railway | `development` (por defecto), `test` o `production` | API |
| `PORT`, `PUERTO` | Puerto de escucha | No manualmente | Entero positivo; `PORT` asignado por Railway prevalece, luego `PUERTO`, luego `3000` | API |
| `HOST` | Interfaz de escucha | No | `0.0.0.0` | API |
| `NIVEL_LOG` | Verbosidad | No | `fatal`, `error`, `warn`, `info`, `debug`, `trace`; `info` | API |
| `CONFIAR_PROXY` | Confianza en cabeceras del proxy | No | Booleano; `false` | API |
| `URL_ARCHIVOS` | Prefijo público de archivos | No | `/archivos` o URL pública si otro servicio sirve esos archivos | API |
| `BARBERHUB_TEST_DATABASE_URL` | Integraciones automatizadas | Solo para integraciones | URI de PostgreSQL en loopback con base `barberhub_wa_test…` | Proceso de pruebas; nunca Railway |

### WhatsApp y atención

| Variable | Finalidad | Obligatoria | Formato / predeterminado | Servicio |
|---|---|---|---|---|
| `WHATSAPP_APP_SECRET` | Valida firma de webhooks y autoriza el canje de Embedded Signup | Sí en producción normal | Secreto de la app Meta; vacío en ejemplo | API |
| `WHATSAPP_TOKEN_VERIFICACION` | Desafío inicial del webhook de Meta | Sí en producción normal | Secreto de verificación; mismo valor en Meta | API |
| `WHATSAPP_VERSION_API` | Versión de Graph | No | `vN.N`; `v25.0` | API |
| `WHATSAPP_CONN_1505885722610919` | Token manual de TESTEANDO por número | Solo si se usa esa fuente de credencial | Token de servicio; sin valor por defecto | API |
| `WHATSAPP_CONN_<PHONE_NUMBER_ID>` | Tokens manuales de otros números | Solo si la conexión manual no usa token guardado | Token de servicio por Phone Number ID | API |
| `WHATSAPP_CONN_<UUID_EN_MAYÚSCULAS_CON_GUIONES_BAJOS>_<PHONE_NUMBER_ID>` | Variante antigua de una credencial manual | No | Token; se consulta si la referencia corta está vacía o ausente | API |
| `WHATSAPP_TOKEN`, `WHATSAPP_LEGACY_BARBERIA_ID` | Conexión global antigua de una sola barbería | Solo para la conexión legada | Token y UUID; vacíos. No sirven como respaldo de una conexión dedicada | API |
| `PERMITIR_WHATSAPP_SIMULADO` | Excepción de pruebas para producción simulada | No | Booleano; `false`. No activar en producción real | API de pruebas |
| `WHATSAPP_SIGNUP_HABILITADO` | Permite altas v4 | No | Booleano; `false` | API |
| `WHATSAPP_COEXISTENCIA_HABILITADA` | Ofrece alta para WhatsApp Business App elegible | No | Booleano; `false`. Requiere Embedded Signup habilitado y autorizado | API |
| `WHATSAPP_SIGNUP_APP_ID`, `WHATSAPP_SIGNUP_CONFIG_ID` | Identificadores del alta oficial | Para habilitar Embedded Signup | 5–32 dígitos; vacíos por defecto | API |
| `WHATSAPP_SIGNUP_TOKEN_DEPURACION` | Debug Token de la aplicación Meta | Para habilitar Embedded Signup | Token de la app; vacío por defecto | API |
| `WHATSAPP_SIGNUP_CLAVE` | Cifrado de tokens guardados e intentos de alta | Para guardar token manual en el panel o habilitar alta Meta | 64 hexadecimales; independiente de BYOK | API |
| `WHATSAPP_SIGNUP_CLAVE_ANTERIOR` | Lectura transitoria durante una rotación | No | 64 hexadecimales o vacío | API |
| `WHATSAPP_PLANTILLA_CONFIRMACION`, `WHATSAPP_PLANTILLA_RECORDATORIO`, `WHATSAPP_PLANTILLA_CANCELACION`, `WHATSAPP_PLANTILLA_EQUIPO`, `WHATSAPP_PLANTILLA_CIERRE_CAJA`, `WHATSAPP_PLANTILLA_SELLOS` | Plantillas globales del canal legado; las dedicadas se asignan en el panel | No | Nombre aprobado por Meta o vacío | API |
| `WHATSAPP_IDIOMA_PLANTILLAS` | Idioma de plantillas globales | No | Código de Meta; `es` | API |
| `RECORDATORIO_HORAS_ANTES` | Antelación general de recordatorios | No | Número entre 0 y 48; `2` | API |
| `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_NUMERO` | Datos para la semilla demo, no configuran la conexión real | No | ID de Meta, número internacional; vacíos | Solo semilla local |

La modalidad, las pausas de conversación y los recordatorios por barbería no tienen una bandera de entorno: se gestionan mediante configuración y estado en PostgreSQL.

### IA BYOK y compatibilidad local

| Variable | Finalidad | Obligatoria | Formato / predeterminado | Servicio |
|---|---|---|---|---|
| `WHATSAPP_IA_CLAVE_MAESTRA` | AES-256-GCM para API Keys de Gemini, OpenAI y DeepSeek | Sí para guardar o usar BYOK | 32 bytes como 64 hexadecimales; vacío deshabilita BYOK | API |
| `WHATSAPP_IA_DATOS_REALES` | Permite evaluación de conversaciones reales con credencial aprobada | No | Booleano; `false`. El simulador BYOK funciona con `false` | API |
| `WHATSAPP_IA_MAX_ENTRADA` | Cota conservadora de entrada por llamada | No | Entero `256–16384`; `6000` | API |
| `WHATSAPP_HORIZONTE_AGENDA_DIAS` | Anchura máxima de búsqueda de agenda y alternativas en el chatbot | No | Entero `1–14`; `7` | API |
| `WHATSAPP_IA_MAX_SALIDA` | Límite de tokens de salida por llamada | No | Entero `64–1024`; `192` | API |
| `WHATSAPP_IA_TIMEOUT_MS` | Tiempo máximo de solicitud HTTP al proveedor | No | Entero `100–12000` ms; `6000` | API |
| `WHATSAPP_IA_OLLAMA_ORIGEN` | Origen privado de Ollama, configurado exclusivamente por operaciones | No | `https://host` autorizado o `http://127.0.0.1:puerto`; sin rutas ni credenciales | API |
| `WHATSAPP_IA_PROVEEDOR` | Motor inicial del simulador comparativo legado | No | `reglas`, `deepseek` u `openai`; `reglas` | API, comparativo local |
| `DEEPSEEK_API_KEY`, `OPENAI_API_KEY` | Exclusivas del simulador comparativo legado, no son claves BYOK | No | API Key o vacío | API, comparativo local |
| `WHATSAPP_IA_DEEPSEEK_MODELO`, `WHATSAPP_IA_OPENAI_MODELO` | Modelos del comparativo legado | No | ID del modelo; `deepseek-flash` y `gpt-6-luna` | API, comparativo local |
| `WHATSAPP_IA_SOLICITUDES_DIA`, `WHATSAPP_IA_TOKENS_DIA` | Cupos del comparativo legado; los cupos BYOK van en el panel | No | Enteros `0–10000` y `0–200000000`; `60` y `100000` | API, comparativo local |
| `WHATSAPP_IA_DEEPSEEK_USD_ENTRADA_M`, `WHATSAPP_IA_DEEPSEEK_USD_SALIDA_M` | Costo estimado del comparativo DeepSeek | No | USD por millón, `0–1000`; `0.3` y `1.2` | API, comparativo local |
| `WHATSAPP_IA_OPENAI_USD_ENTRADA_M`, `WHATSAPP_IA_OPENAI_USD_SALIDA_M` | Costo estimado del comparativo OpenAI | No | USD por millón, `0–1000`; `0.1` y `0.5` | API, comparativo local |

Las API Keys BYOK se gestionan en la ficha de cada barbería, bajo **Inteligencia artificial**, solo por `SUPERADMIN`. La API devuelve el estado, no la clave ni su cifrado. El uso real no recurre a los tokens del comparativo; si falla una credencial dedicada, el bot usa reglas.

### Web, panel y compilación

| Variable | Finalidad | Obligatoria | Formato / predeterminado | Servicio |
|---|---|---|---|---|
| `VITE_GOOGLE_MAPS_KEY` | Maps en el navegador | Solo para funciones de Maps | Clave pública restringida por dominio y API; vacía | Compilación web y panel |
| `VITE_GOOGLE_MAPS_MAP_ID` | Mapa vectorial en navegación | No | Map ID público; vacío | Compilación web |
| `VITE_API_URL` | Cambia el origen de las llamadas de la web | No | URL base pública; vacío usa el mismo origen | Compilación web, no panel |
| `VITE_FECHA_PUBLICACION_LEGAL` | Fecha de vigencia en los documentos públicos | Solo al publicar con fecha aprobada | `AAAA-MM-DD`; vacía para revisión | Compilación web |
| `BACKEND_URL` | Origen de Railway al que el Worker reenvía API y archivos | Sí en Pages para API y archivos | URL HTTPS del backend, sin rutas ni credenciales | Worker de ambos proyectos Pages |
| `ASSETS` | Sirve recursos estáticos | La inyecta Pages | Binding, no una variable manual | Worker de ambos proyectos Pages |
| `NODE_VERSION`, `SKIP_DEPENDENCY_INSTALL` | Herramientas de compilación de Pages | Según el [despliegue de Pages](../frontend/despliegue/DESPLIEGUE.md) | `24` y `true` para el build documentado | Compilación de ambos proyectos Pages |

No uses `VITE_` para claves BYOK, secretos de Meta ni credenciales de base de datos. `.env*` y `.dev.vars*` privados están ignorados; los ejemplos son versionables. El logger HTTP excluye la query de Meta y no registra el cuerpo o cabeceras de credenciales en el acceso normal. No usar logs de WhatsApp simulado con datos personales.
