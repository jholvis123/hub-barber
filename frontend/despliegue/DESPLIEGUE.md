# Despliegue de pruebas: Railway + Cloudflare Pages

```
Cliente / barbería ──► Cloudflare Pages (web de reservas)  ─┐  /api y /archivos
Superadmin         ──► Cloudflare Pages (panel)             ─┼──────────────────► Railway: backend + PostgreSQL
Meta (WhatsApp)    ──────────────────────────── webhook ────┘
```

- **Railway** corre el backend (siempre encendido: bot, avisos y recordatorios) y la base PostgreSQL.
- **Cloudflare Pages** sirve la web y el panel. La compilación de cada app copia `_worker.js` y
  `_routes.json` desde `frontend/despliegue/` a `dist/`. El Worker reenvía `/api/*` y `/archivos/*`
  a Railway desde el dominio de cada web, incluida la sesión del panel.

Costos de referencia (confírmalos en cada sitio): Railway da 30 días de prueba con 5 USD de crédito;
luego el plan Hobby cuesta 5 USD/mes. Cloudflare Pages es gratis.

---

## 1. Railway: base de datos y backend

1. Entra a <https://railway.com> con tu cuenta de GitHub.
2. **New Project → Deploy from GitHub repo →** elige `hub-barber`.
   Railway lee `railway.json` de la raíz: ya sabe cómo instalar, generar Prisma, migrar y arrancar.
3. En el mismo proyecto: **Create → Database → PostgreSQL**.
4. En el servicio del backend (`hub-barber`) → **Variables**, agrega:

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` (Railway lo completa solo) |
   | `NODE_ENV` | `production` |
   | `CONFIAR_PROXY` | `true` |
   | `SECRETO_ENLACES` | un texto aleatorio de 48+ caracteres (ver abajo) |
   | `URL_FRONTEND` | por ahora `https://example.com`; se cambia en el paso 4 |
   | `URL_PANEL_ADMIN` | por ahora `https://example.com`; se cambia en el paso 4 |
   | `PERMITIR_WHATSAPP_SIMULADO` | `false` en producción; `true` solo en una instancia de pruebas aislada |
   | `WHATSAPP_APP_SECRET`, `WHATSAPP_TOKEN_VERIFICACION` | requeridos en producción normal; secretos del servicio backend |
   | `WHATSAPP_IA_DATOS_REALES`, `WHATSAPP_SIGNUP_HABILITADO`, `WHATSAPP_COEXISTENCIA_HABILITADA` | `false` durante las pruebas iniciales |

   Consulta el [inventario de variables](../../backend/VARIABLES-ENTORNO.md) para configurar BYOK o una conexión dedicada.

   Para generar `SECRETO_ENLACES` en tu PowerShell:
   ```powershell
   node -e "console.log(require('crypto').randomBytes(36).toString('base64url'))"
   ```
5. **Volumen para las fotos** (si no, se borran en cada despliegue):
   servicio del backend → **Settings → Volumes → Add volume**, ruta de montaje `/app/backend/almacenamiento`.
6. **Settings → Networking → Generate Domain**. Anota la dirección, por ejemplo
   `https://hub-barber-production.up.railway.app`.
7. Comprueba: abre `https://<tu-backend>/salud`; debe responder que todo está bien.

## 2. Crear tu cuenta de superadmin (desde tu PC)

1. Railway → servicio **Postgres → Variables** → copia `DATABASE_PUBLIC_URL`.
2. En PowerShell, desde la raíz del repositorio (la contraseña la escribes tú; no queda guardada en ningún archivo):
   ```powershell
   $env:DATABASE_URL = "<pega aquí DATABASE_PUBLIC_URL>"
   ```
   ```powershell
   pnpm --dir backend admin:crear
   ```
   ```powershell
   Remove-Item Env:DATABASE_URL
   ```
   La variable de la sesión tiene prioridad sobre tu `.env` local, así que esto escribe en la base de Railway.
3. (Opcional) Cargar la barbería de demostración: repite lo mismo con `pnpm --dir backend db:semilla`.

## 3. Cloudflare Pages: web de reservas y panel

Se crean **dos proyectos** desde el mismo repositorio. En <https://dash.cloudflare.com> →
**Workers & Pages → Create → Pages → Connect to Git →** `hub-barber`.

| Ajuste | Web de reservas | Panel |
|---|---|---|
| Nombre del proyecto | `hub-barber` | `hub-barber-panel` |
| Framework preset | None | None |
| Build command | `npx -y pnpm@12.29.0 install --frozen-lockfile && npx -y pnpm@12.29.0 --filter frontend build` | `npx -y pnpm@12.29.0 install --frozen-lockfile && npx -y pnpm@12.29.0 --filter admin build` |
| Build output directory | `frontend/dist` | `admin/dist` |
| Root directory | *(vacío: la raíz del repo)* | *(vacío: la raíz del repo)* |

Si los proyectos ya existen, verifica que **Build output directory** coincida con esta tabla.

Variables de entorno de **ambos** proyectos (Settings → Variables and Secrets):

| Variable | Valor |
|---|---|
| `BACKEND_URL` | la dirección de Railway del paso 1.6 |
| `NODE_VERSION` | `24` |
| `SKIP_DEPENDENCY_INSTALL` | `true` (la instalación la hace el build command con la versión correcta de pnpm) |

Al terminar tendrás, por ejemplo, `https://hub-barber.pages.dev` y `https://hub-barber-panel.pages.dev`.
Las rutas internas (`/demo`, `/barberias/...`) funcionan solas: Pages sirve `index.html` cuando no hay `404.html`.

## 4. Unir todo

1. En Railway, cambia `URL_FRONTEND` y `URL_PANEL_ADMIN` por las direcciones de Pages. Railway redespliega solo.
   `URL_FRONTEND` es la base de los enlaces que manda el bot y del "Copiar enlace" del panel.
2. Entra al panel (`https://hub-barber-panel.pages.dev`) con tu cuenta de superadmin, crea una barbería,
   servicios y barberos, y actívala.
3. Abre `https://hub-barber.pages.dev/<slug-de-la-barbería>` y haz una reserva de prueba.
   Si usas una instancia aislada con el emulador de conexión legada, haz esta prueba solo con datos ficticios: el emulador puede registrar mensajes.

## 5. WhatsApp real (cuando tengas la app de Meta)

1. En el servicio backend conserva `WHATSAPP_TOKEN_VERIFICACION`, `WHATSAPP_APP_SECRET` y `PERMITIR_WHATSAPP_SIMULADO=false`.
   El token de envío se administra por conexión. Para una conexión manual aprovisionada en el entorno, usa `WHATSAPP_CONN_<PHONE_NUMBER_ID>`; `WHATSAPP_TOKEN` solo se admite en una conexión legada y no es un respaldo.
2. En Meta → WhatsApp → Configuración → Webhook:
   - URL: `https://<tu-backend-en-railway>/api/whatsapp/webhook`
   - Token de verificación: el mismo `WHATSAPP_TOKEN_VERIFICACION`.
   - Suscríbete al campo `messages`.
3. Como superadmin, abre **Barberías → ficha → WhatsApp Business**. Para alta oficial o coexistencia consulta la [guía de Meta](../../backend/WHATSAPP-EMBEDDED-SIGNUP.md). No habilites las banderas hasta la aprobación correspondiente.

## Actualizar

Cada `git push` a `main` redespliega Railway y los dos proyectos de Pages. Las migraciones de la base
se aplican solas al arrancar (`prisma migrate deploy`).

## Si algo falla

- **El backend no arranca:** Railway → Deployments → Logs. Si dice `Variables de entorno inválidas`, indica cuál falta.
- **La web dice "Falta configurar BACKEND_URL":** falta esa variable en Pages; agrégala y vuelve a desplegar.
- **El panel no mantiene la sesión:** entra siempre por la dirección de Pages, no por la de Railway.
- **Las fotos desaparecen tras desplegar:** falta el volumen del paso 1.5.
