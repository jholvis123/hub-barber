# Arquitectura

Monorepo con pnpm workspaces:

| Carpeta     | Qué contiene |
|-------------|--------------|
| `backend/`  | API, lógica de negocio, WhatsApp, recordatorios, tarjetas. Clean Architecture. |
| `frontend/` | Web pública de reservas, con temas intercambiables. |
| `admin/`    | Panel de administración y de dueños de barbería. |

En `backend/contratos-api/` vive `@bar/shared`, el paquete de tipos y constantes
que comparten las tres aplicaciones.

---

## Backend — Clean Architecture

```
backend/src/
├── domain/             Entidades, tipos y reglas de negocio por funcionalidad
├── application/        Casos de uso, puertos y DTO por funcionalidad
├── infrastructure/     Adaptadores: Prisma, WhatsApp, cola, archivos y multimedia
│   └── persistencia/   Cliente Prisma y repositorios por funcionalidad
└── api/                Adaptadores de entrada y arranque
    ├── http/           Fastify, rutas, controladores y validación HTTP
    ├── workers/        Entrada para tareas de la cola
    ├── cli/            Comandos de terminal
    └── composicion/    Ensambla las implementaciones y levanta el servidor
```

El backend sigue siendo una sola app Node.js/TypeScript. `backend/prisma/`
contiene el esquema, las migraciones y la semilla; `backend/contratos-api/`
contiene el contrato que consumen las dos aplicaciones web.

### Dirección de dependencias

```
api/http, api/workers ──► application ──► domain
infrastructure       ──► application / domain
api/composicion      ──► construye y conecta las implementaciones
```

- `domain/` depende solo de sí mismo. `application/` usa el dominio y define los puertos que necesita.
- `infrastructure/` implementa los puertos sin importar rutas ni controladores de `api/`.
- Las rutas y los trabajadores llaman a casos de uso. El arranque y el comando de alta de administrador conectan las implementaciones concretas.
- `tests/arquitectura.test.ts` comprueba estas fronteras.

Por ejemplo, la entrada HTTP de reservas vive en `api/http/reservas/`, el caso
`CrearReserva` en `application/reservas/casos/`, la entidad `Reserva` en
`domain/reservas/` y el repositorio Prisma en `infrastructure/persistencia/reservas/`.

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
| `tarjetas`       | Imagen PNG de la cita; una plantilla por tema (`infrastructure/tarjetas/plantillas/`) |
| `pagos`          | Acuerdo de pago de cada barbero (sueldo, % fijo, % por servicio, mixta), comisión, periodos y liquidación (cierre, pago, "Mis pagos") |
| `caja`           | Cerrar cita con cobro (quién atendió, descuento, efectivo o QR) y caja de efectivo del día (salidas, cierre) |

### Cómo se hablan los módulos

- **Síncrono:** por casos de uso, a través de un adaptador cuando hay que conectar dos interfaces
  (ej. `bot-whatsapp` usa `ReservasClienteAdaptador`, que llama a los casos de uso de `reservas`).
- **Asíncrono:** por tareas en la cola (pg-boss). El contrato está en `application/compartido/mensajeria/tareas-reserva.ts`:
  `reservas` publica y `bot-whatsapp` procesa. Ninguno importa al otro.
- Los trabajadores de la cola viven en `api/workers/`; las rutas HTTP, en `api/http/`.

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

- Los casos de uso del panel viven en `application/` y sus rutas `*-admin.rutas.ts` en `api/http/`.
- **Sesión:** cookie `sesion_admin` (HttpOnly, SameSite=Strict, Secure en producción) con un token aleatorio;
  la base guarda solo su hash. Vence tras 12 h sin uso y a los 7 días como máximo. Se puede cerrar en todos los equipos.
- **Contraseñas:** scrypt con sal; mínimo 12 caracteres. 5 fallos seguidos bloquean 15 min (por cuenta y por IP).
- **CSRF:** toda petición que cambia datos debe traer la cabecera `X-Panel: 1`.
- **Roles:**
  - `SUPERADMIN`: todo, incluidas las reglas de cada barbería y las cuentas del equipo.
  - `DUENO`: solo su barbería (agenda, equipo, servicios, clientes y algunos datos; no cambia enlace, tema, zona, número de Meta, estado ni reglas).
  - `CAJERO`: solo su barbería; ve los datos, la agenda y los barberos, y cierra citas si las reglas se lo permiten.
  - `BARBERO`: sus propias citas (`/mi-agenda`).
- **Ganchos de acceso** en `api/composicion/contenedor.ts`: `requerirEquipoBarberia(["DUENO","CAJERO"])` protege lo que comparten dueño y cajero
  (ver la barbería, agenda, lista de barberos, leer reglas); `requerirBarberiaPropia` (solo `DUENO`) protege el resto de `/barberias/:barberiaId/...`.
- **Reglas de la barbería** (`domain/barberias/reglas-barberia.ts`, columna JSON `barberias.reglas`): modalidades de pago, base de la comisión,
  periodo, permisos por rol y tarjeta de sellos. Solo el superadmin las cambia. `leerReglas` completa lo que falte con los valores por defecto.
  Se aplican `cerrarCita`, `aplicarDescuento`, `registrarDevolucion`, `cambiarAcuerdos`, `verGananciasTodos` y `verGananciasPropias`.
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
| GET / PUT | `/barberias/:id/reglas` | Reglas de la barbería (leer: dueño, cajero y superadmin; guardar: solo SUPERADMIN) |
| GET / POST | `/usuarios?barberiaId=&rol=` | Cuentas del equipo de todas las barberías; crear dueño, cajero o barbero (solo SUPERADMIN) |
| PATCH | `/usuarios/:usuarioId` | `{activo}`: quitar el acceso cierra sus sesiones (solo SUPERADMIN) |
| POST | `/barberias/:id/reservas/:reservaId/cobro` | Cerrar la cita: `{barberoId, metodo, descuentoCentavos, descuentoPor}` (dueño y cajero, según permisos) |
| GET | `/barberias/:id/caja` | Caja abierta (o la última cerrada), movimientos y citas atendidas sin cobrar |
| POST | `/barberias/:id/caja/abrir` · `/salidas` · `/cerrar` · `/reabrir` | Abrir con cambio, sacar efectivo (adelanto, insumos, otro), cerrar contando, volver a abrir |
| GET / PUT | `/barberias/:id/barberos/:barberoId/acuerdo` | Acuerdo de pago (dueño con permiso `cambiarAcuerdos` y superadmin) |
| POST | `/barberias/:id/reservas/:reservaId/devolucion` | Devolver dinero de una cita cobrada: `{montoCentavos, culpaBarbero, nota}` (permiso `registrarDevolucion`) |
| GET | `/barberias/:id/pagos?desde=` | Liquidación del periodo abierto (o de uno cerrado) de cada barbero (dueño y superadmin) |
| POST | `/barberias/:id/pagos/cerrar` · `/pagos/:liquidacionId/pagada` | Cerrar el periodo con las faltas `{desde, faltas}`; marcar pagada `{metodo}` |
| GET | `/mis-pagos` | Lo que va ganando el barbero y sus liquidaciones anteriores (solo BARBERO, permiso `verGananciasPropias`) |
| GET | `/mi-barberia` | Nombre, tema y color de la barbería de la sesión (para pintar el panel) |

### Web del panel (`admin/`)

App aparte (Vite + React + Tailwind + react-query), puerto 5174. En desarrollo Vite reenvía `/api` y `/archivos` al backend,
así la cookie de sesión es del mismo origen. En producción conviene servirla en el mismo dominio que la API (p. ej. `/panel`)
o en un subdominio con `URL_PANEL_ADMIN` configurado.

**Panel del dueño (`/mi`):** mismo sitio y misma sesión; pensado para el celular, con pestañas abajo
(Hoy, Agenda, Equipo, Servicios, Clientes, Ajustes). Reutiliza las pantallas del superadmin. El superadmin crea el acceso
en la pestaña Datos de cada barbería.

**Panel del cajero (`/caja`):** igual que el del dueño, con Hoy, Caja (`/caja/efectivo`), Agenda y Mi cuenta. El dueño tiene la caja en `/mi/caja`.
Los pagos del equipo están dentro de Equipo (`/mi/barberos/pagos`). El barbero ve sus citas y sus pagos (`/mis-citas/pagos`).

**Cobros y caja:**
- Cerrar una cita es un solo paso (`CerrarCita`): si seguía vigente se marca atendida y se guarda el cobro en la misma transacción.
  Si ya estaba atendida sin cobrar, aparece en "Por cobrar" y solo se registra el cobro.
- La comisión se calcula al cobrar con el acuerdo vigente del barbero que atendió y la base de las reglas
  (lo cobrado, el precio normal o según quién dio el descuento), y queda congelada en `cobros`.
- Cada servicio tiene su % de comisión (`servicios.comision_porcentaje`), obligatorio si la barbería paga "por servicio".
  Un barbero "por servicio" cobra ese %; su acuerdo solo guarda las excepciones (servicio → %). Orden: excepción del barbero,
  % del servicio, 0. Poner o cambiar el % pide el permiso `cambiarAcuerdos` y rige desde el próximo cobro.
- Al agregar un barbero se elige cómo se le paga: el barbero y su acuerdo se guardan en la misma transacción.
- Los acuerdos nunca se editan: cada cambio agrega una fila. Si las reglas no permiten cambios a mitad de periodo,
  el nuevo empieza con el próximo periodo (lunes, día 1 o 16, o día 1 del mes).
- Solo una caja abierta por barbería (índice parcial). Debe haber = cambio inicial + efectivo − salidas; el QR no se cuenta.
  Al cerrar se guarda lo esperado y lo contado, y se encola `caja-cerrada`: el dueño recibe el resumen por WhatsApp
  (texto dentro de las 24 h; fuera, la plantilla `WHATSAPP_PLANTILLA_CIERRE_CAJA` si está configurada).
- Devolver (`RegistrarDevolucion`): total o una parte de lo cobrado. En efectivo sale de la caja abierta como salida `devolucion`;
  por QR no toca la caja. Si fue falla del barbero pierde la comisión proporcional a lo devuelto; si no, la conserva.

**Liquidación (`LiquidarPagos`):**
- El periodo abierto empieza donde terminó el último cierre (o el periodo actual si nunca se cerró uno) y dura lo que dicen las reglas.
- Mientras está abierto se calcula en vivo: sueldo (por los días que rigió cada acuerdo; proporcional si entró a mitad, según las reglas),
  − faltas (un día de sueldo cada una, si las reglas lo piden), + comisiones congeladas, − comisión perdida en devoluciones,
  − adelantos, − lo que quedó debiendo del periodo anterior.
- El dueño lo cierra desde su último día anotando las faltas: se guardan `cierres_periodo` y una `liquidaciones` por barbero
  (con sus líneas congeladas), y cada cobro, devolución y adelanto queda enlazado a su liquidación. Lo que llega después entra en el siguiente.
- Después marca cada liquidación como pagada (efectivo, transferencia o QR). Un total negativo no se paga: pasa al periodo siguiente.

**Tarjeta de sellos (`TarjetaSellos`):** el cliente se identifica por su teléfono. La tarjeta es la suma de `movimientos_sello`
(visita +1, manual +1, canje −meta, vencido −saldo); `reserva_id` es único, así una cita mueve la tarjeta una sola vez.
- Cada cita cobrada (`CerrarCita`) suma un sello y, si las reglas lo piden, encola `sello-sumado`: el cliente recibe por WhatsApp
  cuántos lleva (texto dentro de las 24 h; fuera, la plantilla `WHATSAPP_PLANTILLA_SELLOS`).
- Con el premio listo, al cobrar se puede "usar premio": la cita sale gratis como descuento del dueño, el barbero cobra su comisión
  sobre el precio normal y la tarjeta baja la meta. Esa cita no suma sello.
- Si los sellos vencen, se pierden tras 180 días sin sumar uno (se anota un movimiento `vencido` al volver).
- La web muestra la tarjeta en "Tus datos" solo cuando el teléfono viene verificado por el enlace del bot.
  El dueño la ve en Clientes y puede sumar un sello a mano por una visita sin reserva.

**Colores:** el superadmin usa un panel blanco y negro, adaptado a escritorio, tablet y celular. Los paneles del dueño,
cajero y barbero son oscuros, pensados para el celular, y toman el color de la web de su barbería (`marca.colorPrimario`).
`app/usar-tema-panel.ts` pone la clase `tema-marca` en `<html>` y las variables `--color-acento` y `--color-sobre-acento`;
`core/utilidades/color.ts` aclara el color hasta que se lea sobre el fondo oscuro y elige texto blanco o negro según el contraste.
Los tokens viven en `estilos/global.css` (superadmin) y `estilos/tema-marca.css` (marca).

```
admin/src/
├── app/          # arranque, proveedores, rutas y marcos por rol (Marco, MarcoDueno, MarcoCajero, MarcoBarbero)
├── core/
│   ├── api/      # cliente (cookie + cabecera X-Panel) y endpoints por recurso
│   ├── consultas/# hooks de react-query, incluida la sesión
│   └── utilidades/ # horas, zona horaria, horario semanal, textos de actividad
├── estilos/      # tokens del superadmin (global.css) y de los paneles con marca (tema-marca.css)
├── paginas/      # entrar, barberias, barberia (pestañas, incluida Reglas), barbero (con su acuerdo de pago), caja (cobro, salidas, devolución),
│                 # pagos (Pagos del equipo y Mis pagos), actividad, cuenta, usuarios, dueno (Hoy y Ajustes)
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

- La barbería guarda `latitud` y `longitud` (las valida `domain/barberias/ubicacion.ts`). El dueño o el superadmin las marcan en el panel moviendo el mapa bajo un pin fijo, buscando la dirección o con "Estoy en la barbería".
- La página `/:slug/como-llegar` (`frontend/src/paginas/como-llegar/`) guía al cliente sin salir de la web: mapa de Google, ruta de Routes API a pie, en auto o en moto, indicaciones con voz, "Ya casi llegas" con la foto de la entrada y pantalla de llegada.
- La ruta se pide desde el navegador; el backend no llama a Google. Se recalcula si el cliente se aleja más de 50 m (como mucho cada 8 s).
- Avisos de llegada: el cliente avisa "en camino" o "llegó" con su `tokenGestion` (`POST /api/barberias/:slug/reservas/:id/llegada`). Se guardan en la reserva (`llegada`, `llegadaEn`; "llegó" no vuelve atrás) y el panel los muestra en la agenda. No usan WhatsApp.
- Variables de entorno (web y panel): `VITE_GOOGLE_MAPS_KEY` (obligatoria para el mapa) y `VITE_GOOGLE_MAPS_MAP_ID` (opcional, activa inclinación y giro). Sin clave, la web muestra solo la dirección. La clave nunca va en el repositorio: debe estar restringida por dominio y con Maps JavaScript API, Routes API y Geocoding API activas.

## Convenciones

- Las cuatro capas usan los nombres `domain`, `application`, `infrastructure` y `api`; dentro de ellas, los nombres siguen en español y las carpetas usan `kebab-case`.
- Un archivo = una responsabilidad.
- Comentarios cortos, de una línea, solo donde aportan.
- Mercado: Bolivia — moneda BOB (precios en centavos), zona `America/La_Paz`, teléfonos `+591`.
