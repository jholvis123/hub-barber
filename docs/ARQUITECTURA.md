# Arquitectura

Monorepo con pnpm workspaces:

| Carpeta     | Qué contiene |
|-------------|--------------|
| `backend/`  | API, lógica de negocio, WhatsApp, recordatorios, tarjetas. Clean Architecture. |
| `frontend/` | Web de reserva animada. Núcleo sin diseño + temas intercambiables. |
| `admin/`    | Panel de administración. |
| `shared/`   | Esquemas Zod, tipos y constantes que usan backend y frontend. |

---

## Backend — Clean Architecture

```
backend/src/
├── arranque/          # punto de entrada: arma dependencias y levanta el servidor
├── compartido/
│   ├── contratos/     # interfaces comunes (Reloj, ColaTareas, FirmadorEnlaces...) y tareas entre módulos
│   ├── reglas/        # Dinero, Telefono, ZonaHoraria, errores base
│   ├── infra/         # entorno (.env), cola pg-boss, logger, enlaces firmados, almacén de archivos
│   │   └── base-datos/   # cliente Prisma y su código generado
│   └── http/          # servidor Fastify, esquemas comunes, manejo de errores
└── modulos/<modulo>/
    ├── reglas/        # reglas de negocio puras
    ├── contratos/     # interfaces (repositorios, servicios externos) y DTO
    ├── casos/         # casos de uso
    ├── infra/         # implementaciones: Prisma, WhatsApp, adaptadores a otros módulos
    └── entrada/       # rutas HTTP, controladores, esquemas y trabajadores de la cola
```

### Regla de dependencias (obligatoria)

```
entrada  ──►  casos  ──►  reglas
infra    ──►  contratos / reglas  (implementa sus interfaces)
```

- `reglas` no importa nada de otras carpetas, ni Prisma, ni Fastify, ni librerías externas.
- `casos` solo conoce `reglas` y `contratos`.
- `infra` y `entrada` dependen hacia adentro, nunca al revés.
- Un módulo usa a otro **solo a través de sus casos de uso o contratos**, nunca leyendo su `infra`.
- Las dependencias se conectan en `arranque/` (inyección manual).

### Módulos

| Módulo           | Responsabilidad |
|------------------|-----------------|
| `barberias`      | Tenants: datos, número de WhatsApp, tema y marca, zona horaria |
| `barberos`       | Barberos de cada barbería, fotos (retrato y cuerpo entero), orden, estado |
| `servicios`      | Servicios, precio (centavos BOB), duración, foto o video de 5 s |
| `horarios`       | Horario laboral, descansos, bloqueos |
| `clientes`       | Clientes identificados por teléfono (+591) |
| `disponibilidad` | Cálculo de horas libres (lo más crítico: con pruebas) |
| `reservas`       | Crear, confirmar, cancelar; enlaces de invitación y de gestión; publica tareas en la cola |
| `bot-whatsapp`   | Webhook, enlace de reserva, tarjeta, recordatorios y avisos al barbero y al dueño |
| `sesiones`       | Administradores del panel: inicio de sesión, sesiones, roles, contraseñas |
| `auditoria`      | Consulta de la bitácora de cambios del panel |
| `tarjetas`       | Imagen PNG de la cita; una plantilla por tema (`infra/plantillas`) |

### Cómo se hablan los módulos

- **Síncrono:** solo por casos de uso, a través de un *adaptador* en `infra/` del módulo que pide
  (ej. `bot-whatsapp` usa `ReservasClienteAdaptador`, que llama a los casos de uso de `reservas`).
- **Asíncrono:** por tareas en la cola (pg-boss). El contrato está en `compartido/contratos/tareas-reserva.ts`:
  `reservas` publica y `bot-whatsapp` procesa. Ninguno importa al otro.
- Los trabajadores de la cola viven en `entrada/`, igual que las rutas HTTP.

---

## Frontend — núcleo + temas

```
frontend/src/
├── app/          # arranque: proveedores (Query, tema) y rutas
├── paginas/      # pantallas enrutables; solo eligen qué tema pintar
├── core/         # lógica SIN diseño
│   ├── api/         # cliente HTTP y endpoints
│   ├── reserva/     # estado (Zustand), hooks y flujo de pasos
│   ├── barberia/    # carga de la barbería y su tema
│   └── utilidades/  # fechas (America/La_Paz), moneda (Bs), teléfono (+591)
├── motion/       # piezas de animación reutilizables (GSAP / Motion)
├── ui/           # componentes neutros reutilizables (botón, icono...)
├── temas/
│   ├── registro.ts  # mapa id-de-tema -> tema
│   ├── base/        # tema por defecto; los demás heredan y sobrescriben
│   ├── editorial/   # tema claro
│   └── nocturno/    # tema oscuro
└── estilos/      # CSS global y Tailwind
```

Cada tema tiene la misma forma:

| Archivo o carpeta | Contenido |
|-------------------|-----------|
| `tokens.ts`       | colores, tipografías, radios, sombras (variables CSS) |
| `animaciones.ts`  | intro, transición entre pasos, celebración |
| `componentes/` | piezas visuales propias del tema |
| `pasos/`       | Intro, ElegirBarbero, ElegirServicio, ElegirHora, Confirmado |

### Reglas del frontend

- `core/` nunca importa de `temas/`, `motion/` ni `ui/`.
- Los temas usan `core/` (hooks) para datos y lógica; no llaman a la API directamente.
- `motion/` no conoce colores ni marcas: recibe todo por props o tokens.
- Un tema nuevo = copiar `base/`, cambiar `tokens.ts` y solo los pasos que cambian, y registrarlo en `temas/registro.ts`.

---

## Panel de administración (`/api/admin`)

- Mismo backend; cada módulo suma sus casos de uso en `casos/` y sus rutas `*-admin.rutas.ts` en `entrada/`.
- **Sesión:** cookie `sesion_admin` (HttpOnly, SameSite=Strict, Secure en producción) con un token aleatorio;
  la base guarda solo su hash. Vence tras 12 h sin uso y a los 7 días como máximo. Se puede cerrar en todos los equipos.
- **Contraseñas:** scrypt con sal; mínimo 12 caracteres. 5 fallos seguidos bloquean 15 min (por cuenta y por IP).
- **CSRF:** toda petición que cambia datos debe traer la cabecera `X-Panel: 1`.
- **Roles:** `SUPERADMIN` (todo) y `DUENO` (solo su barbería: agenda, equipo, servicios, clientes y algunos datos; no cambia enlace, tema, zona, número de Meta ni el estado). El gancho `requerirBarberiaPropia` lo aplica en todas las rutas `/barberias/:barberiaId/...`.
- **Auditoría:** cada cambio queda en la tabla `auditoria` (quién, qué, cuándo, desde qué IP).
- Barberos y servicios no se borran, se desactivan: las reservas pasadas los siguen nombrando.
- El primer administrador se crea en la terminal: `pnpm --dir backend admin:crear`.

| Método | Ruta (bajo `/api/admin`) | Para qué |
|---|---|---|
| POST / GET / DELETE | `/sesion` | Entrar, quién soy, salir (`?todas=1` en todos los equipos) |
| POST | `/sesion/contrasena` | Cambiar contraseña |
| GET / POST | `/barberias` | Listar, crear |
| GET / PATCH | `/barberias/:id` | Ver, editar, activar o desactivar |
| GET / POST | `/barberias/:id/servicios` | Listar, crear |
| PATCH | `/barberias/:id/servicios/:servicioId` | Editar, desactivar |
| PUT | `/barberias/:id/servicios/orden` | Reordenar |
| PUT / DELETE | `/barberias/:id/servicios/:servicioId/media` | Subir (multipart, campo `archivo`, `?inicio=` en segundos) o quitar la foto o el video |
| GET / POST | `/barberias/:id/barberos` | Listar, crear |
| GET / PATCH | `/barberias/:id/barberos/:barberoId` | Ver, editar, desactivar |
| PUT | `/barberias/:id/barberos/orden` | Reordenar |
| PUT | `/barberias/:id/barberos/:barberoId/servicios` | Servicios que hace |
| PUT / DELETE | `/barberias/:id/barberos/:barberoId/fotos/:tipo` | Subir (multipart, campo `foto`) o quitar `retrato` / `cuerpo` |
| GET / PUT | `/barberias/:id/barberos/:barberoId/horario` | Horario semanal |
| GET / POST / DELETE | `/barberias/:id/barberos/:barberoId/bloqueos` | Vacaciones y días libres |
| GET | `/barberias/:id/reservas?desde=&hasta=&barberoId=` | Agenda (máx. 31 días) con resumen del periodo |
| POST | `/barberias/:id/reservas/:reservaId/estado` | `{accion}`: confirmar, cancelar, completar (vino), no-asistio |
| GET | `/barberias/:id/clientes?buscar=` | Clientes con conteo de visitas, faltas y cancelaciones |
| GET | `/barberias/:id/clientes/:clienteId` | Historial de un cliente |
| GET | `/auditoria?barberiaId=` | Últimos cambios |
| GET / POST | `/barberias/:id/duenos` | Accesos de dueño (solo SUPERADMIN) |
| PATCH | `/barberias/:id/duenos/:duenoId` | `{activo}`: desactivar cierra sus sesiones |

### Web del panel (`admin/`)

App aparte (Vite + React + Tailwind + react-query), puerto 5174. En desarrollo Vite reenvía `/api` y `/archivos` al backend,
así la cookie de sesión es del mismo origen. En producción conviene servirla en el mismo dominio que la API (p. ej. `/panel`)
o en un subdominio con `URL_PANEL_ADMIN` configurado.

**Panel del dueño (`/mi`):** mismo sitio y misma sesión; pensado para el celular, con pestañas abajo
(Hoy, Agenda, Equipo, Servicios, Clientes, Ajustes). Reutiliza las pantallas del superadmin. El superadmin crea el acceso
en la pestaña Datos de cada barbería.

```
admin/src/
├── app/          # arranque, proveedores, rutas y Marco (barra lateral + protección de rutas)
├── core/
│   ├── api/      # cliente (cookie + cabecera X-Panel) y endpoints por recurso
│   ├── consultas/# hooks de react-query, incluida la sesión
│   └── utilidades/ # horas, zona horaria, horario semanal, textos de actividad
├── paginas/      # entrar, barberias, barberia (pestañas), barbero, actividad, cuenta, dueno (Hoy y Ajustes)
└── ui/           # componentes genéricos y avisos
```

## Fotos y archivos

- **Las imágenes no van en la base de datos.** Viven en el almacén de archivos (`backend/almacenamiento/publico/`);
  la tabla guarda solo la *clave* (`barberias/<id>/barberos/<id>/retrato-1a2b3c4d.webp`).
  La URL se arma al responder (`URL_ARCHIVOS` + clave), así se puede pasar a S3/R2 o un CDN sin migrar datos.
- `ActualizarFotoBarbero` (módulo `barberos`) reduce la foto, la convierte a WebP con transparencia,
  le pone un nombre nuevo (caché de un año sin riesgo) y borra la versión anterior.
- Cada barbero tiene dos fotos con fondo transparente: `retrato` (medio cuerpo) y `cuerpo` (entero).
  Cada tema elige cuál mostrar.
- Las fotos originales de la demo están en `backend/prisma/semillas/fotos/` (`<nombre>-retrato.webp`, `<nombre>-cuerpo.webp`).
- Cada servicio puede tener una foto o un video. El video se recorta en el servidor con ffmpeg (paquete `@ffmpeg-installer/ffmpeg`): 5 s desde `inicio`, sin sonido, H.264 de hasta 1080 px, más una portada webp.
- `estiloServicios` de la barbería (solo el superadmin lo cambia) decide cómo lo ve el cliente: `desplegable` (se abre bajo el servicio elegido) o `miniatura` (miniatura y hoja inferior).
- `estiloBarberos` (solo el superadmin) es el fondo de "Elige tu barbero" en el tema Nocturno: `clasico` (se desliza la tarjeta), `marquesina`, `cintas` o `anillo` (el nombre de la barbería se mueve detrás, el barbero flota y al cambiar solo se mueve su cuerpo).
- La barbería puede tener una foto de la entrada (`fotoEntrada`), que el cliente ve al llegar en "Cómo llegar".

## Ubicación y "Cómo llegar"

- La barbería guarda `latitud` y `longitud` (las valida `reglas/ubicacion.ts`). El dueño o el superadmin las marcan en el panel moviendo el mapa bajo un pin fijo, buscando la dirección o con "Estoy en la barbería".
- La página `/:slug/como-llegar` (`frontend/src/paginas/como-llegar/`) guía al cliente sin salir de la web: mapa de Google, ruta de Routes API a pie, en auto o en moto, indicaciones con voz, "Ya casi llegas" con la foto de la entrada y pantalla de llegada.
- La ruta se pide desde el navegador; el backend no llama a Google. Se recalcula si el cliente se aleja más de 50 m (como mucho cada 8 s).
- Avisos de llegada: el cliente avisa "en camino" o "llegó" con su `tokenGestion` (`POST /api/barberias/:slug/reservas/:id/llegada`). Se guardan en la reserva (`llegada`, `llegadaEn`; "llegó" no vuelve atrás) y el panel los muestra en la agenda. No usan WhatsApp.
- Variables de entorno (web y panel): `VITE_GOOGLE_MAPS_KEY` (obligatoria para el mapa) y `VITE_GOOGLE_MAPS_MAP_ID` (opcional, activa inclinación y giro). Sin clave, la web muestra solo la dirección. La clave nunca va en el repositorio: debe estar restringida por dominio y con Maps JavaScript API, Routes API y Geocoding API activas.

## Convenciones

- Nombres de carpetas y archivos en español, `kebab-case` para carpetas.
- Un archivo = una responsabilidad.
- Comentarios cortos, de una línea, solo donde aportan.
- Mercado: Bolivia — moneda BOB (precios en centavos), zona `America/La_Paz`, teléfonos `+591`.
