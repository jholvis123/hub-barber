# Arquitectura

Monorepo con pnpm workspaces:

| Carpeta     | Qué contiene |
|-------------|--------------|
| `backend/`  | API, lógica de negocio, WhatsApp, recordatorios, tarjetas. Clean Architecture. |
| `frontend/` | Web de reserva animada. Núcleo sin diseño + temas intercambiables. |
| `shared/`   | Esquemas Zod, tipos y constantes que usan backend y frontend. |

---

## Backend — Clean Architecture

```
backend/src/
├── arranque/            # punto de entrada: arma dependencias y levanta el servidor
├── compartido/          # código común a todos los módulos (mismas 4 capas)
└── modulos/<modulo>/
    ├── dominio/         # reglas de negocio puras
    │   ├── entidades/
    │   ├── objetos-valor/
    │   ├── repositorios/   # SOLO interfaces
    │   ├── errores/
    │   └── calculos/      # funciones puras de negocio (ej. cálculo de horarios libres)
    ├── aplicacion/      # casos de uso (orquestan el dominio)
    │   ├── casos-uso/
    │   ├── dto/
    │   └── puertos/        # interfaces de servicios externos (WhatsApp, cola, reloj...)
    ├── infraestructura/ # implementaciones concretas
    │   ├── repositorios/   # Prisma
    │   ├── mapeadores/     # fila de BD <-> entidad
    │   └── adaptadores/    # implementan un puerto usando otro módulo (ej. reservas -> disponibilidad)
    └── presentacion/    # HTTP
        ├── rutas/
        ├── controladores/
        └── esquemas/       # validación de entrada/salida
```

### Regla de dependencias (obligatoria)

```
presentacion  ──►  aplicacion  ──►  dominio
infraestructura ─► aplicacion / dominio  (implementa sus interfaces)
```

- `dominio` no importa nada de otras capas, ni Prisma, ni Fastify, ni librerías externas.
- `aplicacion` solo conoce `dominio` y sus propios `puertos` (interfaces).
- `infraestructura` y `presentacion` dependen hacia adentro, nunca al revés.
- Un módulo usa a otro **solo a través de sus casos de uso o puertos**, nunca leyendo su infraestructura.
- Las dependencias se conectan en `arranque/` (inyección manual).

### Módulos

| Módulo           | Responsabilidad |
|------------------|-----------------|
| `barberias`      | Tenants: datos, número de WhatsApp, tema y marca, zona horaria |
| `barberos`       | Barberos de cada barbería, fotos (retrato y cuerpo entero), orden, estado |
| `servicios`      | Servicios, precio (centavos BOB), duración |
| `horarios`       | Horario laboral, descansos, bloqueos |
| `clientes`       | Clientes identificados por teléfono (+591) |
| `disponibilidad` | Cálculo de horas libres (lo más crítico: con pruebas) |
| `reservas`       | Crear, confirmar, cancelar; enlaces de invitación y de gestión; publica "reserva creada" en la cola |
| `mensajeria`     | Bot de WhatsApp (webhook), tarjeta de confirmación y recordatorios (`presentacion/trabajadores`) |
| `identidad`      | Administradores del panel: inicio de sesión, sesiones, roles, contraseñas |
| `auditoria`      | Consulta de la bitácora de cambios del panel |
| `tarjetas`       | Imagen PNG de la cita; una plantilla por tema (`infraestructura/plantillas`) |

### Cómo se hablan los módulos

- **Síncrono:** solo por casos de uso, a través de un *adaptador* en `infraestructura/adaptadores/` del módulo que pide
  (ej. `mensajeria` usa `ReservasClienteAdaptador`, que llama a los casos de uso de `reservas`).
- **Asíncrono:** por tareas en la cola (pg-boss). El contrato está en `compartido/aplicacion/tareas/`:
  `reservas` publica `reserva-creada` y `mensajeria` la procesa. Ninguno importa al otro.
- `presentacion/trabajadores/` es la puerta de entrada de las tareas, como `presentacion/rutas/` lo es de HTTP.

### Compartido

- `dominio/` — objetos de valor comunes: `Dinero`, `Telefono`, `ZonaHoraria`, errores base.
- `aplicacion/puertos/` — `Reloj`, `GeneradorId`, `ColaTareas`, `FirmadorEnlaces`, `AlmacenArchivos`.
- `aplicacion/tareas/` — nombres y datos de las tareas que cruzan módulos.
- `infraestructura/` — `config` (variables .env), `base-datos` (Prisma), `cola` (pg-boss), `logger`, `seguridad` (enlaces cifrados y firmados, JWE), `almacenamiento` (fotos y tarjetas).
- `presentacion/http/` — servidor Fastify, plugins, middlewares (resolver barbería), manejo de errores.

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
│   ├── tipos/
│   └── utilidades/  # fechas (America/La_Paz), moneda (Bs), teléfono (+591)
├── motion/       # piezas de animación reutilizables (GSAP / Motion)
├── ui/           # componentes neutros reutilizables (botón, icono...)
├── temas/
│   ├── registro/    # mapa id-de-tema -> tema
│   ├── base/        # tema por defecto; los demás heredan y sobrescriben
│   ├── editorial/   # tema claro
│   └── nocturno/    # tema oscuro
└── estilos/      # CSS global y Tailwind
```

Cada tema tiene la misma forma:

| Carpeta        | Contenido |
|----------------|-----------|
| `tokens/`      | colores, tipografías, radios, sombras (variables CSS) |
| `animaciones/` | intro, transición entre pasos, celebración |
| `componentes/` | piezas visuales propias del tema |
| `pasos/`       | Intro, ElegirBarbero, ElegirServicio, ElegirHora, Confirmado |

### Reglas del frontend

- `core/` nunca importa de `temas/`, `motion/` ni `ui/`.
- Los temas usan `core/` (hooks) para datos y lógica; no llaman a la API directamente.
- `motion/` no conoce colores ni marcas: recibe todo por props o tokens.
- Un tema nuevo = copiar `base/`, cambiar `tokens/` y solo los pasos que cambian, y registrarlo en `temas/registro/`.

---

## Panel de administración (`/api/admin`)

- Mismo backend; cada módulo suma sus casos de uso en `aplicacion/casos-uso/admin/` y sus rutas `*-admin.rutas.ts`.
- **Sesión:** cookie `sesion_admin` (HttpOnly, SameSite=Strict, Secure en producción) con un token aleatorio;
  la base guarda solo su hash. Vence tras 12 h sin uso y a los 7 días como máximo. Se puede cerrar en todos los equipos.
- **Contraseñas:** scrypt con sal; mínimo 12 caracteres. 5 fallos seguidos bloquean 15 min (por cuenta y por IP).
- **CSRF:** toda petición que cambia datos debe traer la cabecera `X-Panel: 1`.
- **Roles:** `SUPERADMIN` (todo) y `DUENO` (reservado para que cada barbería gestione lo suyo más adelante).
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

### Web del panel (`admin/`)

App aparte (Vite + React + Tailwind + react-query), puerto 5174. En desarrollo Vite reenvía `/api` y `/archivos` al backend,
así la cookie de sesión es del mismo origen. En producción conviene servirla en el mismo dominio que la API (p. ej. `/panel`)
o en un subdominio con `URL_PANEL_ADMIN` configurado.

```
admin/src/
├── app/          # arranque, proveedores, rutas
├── core/
│   ├── api/      # cliente (cookie + cabecera X-Panel) y endpoints por recurso
│   ├── consultas/# hooks de react-query (claves de caché en un solo lugar)
│   ├── sesion/   # quién está conectado, entrar, salir
│   └── utilidades/ # horas, zona horaria, horario semanal, textos de actividad
├── diseno/       # Marco: barra lateral + protección de rutas
├── paginas/      # entrar, barberias, barberia (pestañas), barbero, actividad, cuenta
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

## Convenciones

- Nombres de carpetas y archivos en español, `kebab-case` para carpetas.
- Un archivo = una responsabilidad.
- Mercado: Bolivia — moneda BOB (precios en centavos), zona `America/La_Paz`, teléfonos `+591`.
