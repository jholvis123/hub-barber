# Bar — reservas para barberías con WhatsApp

Plataforma multi-barbería: el cliente escribe por WhatsApp, recibe un enlace,
reserva en una web animada con el diseño de su barbería y recibe la confirmación
como tarjeta por WhatsApp.

- [Arquitectura y organización del código](backend/ARQUITECTURA.md)
- [Despliegue en Railway y Cloudflare Pages](frontend/despliegue/DESPLIEGUE.md)

## Requisitos

- Node.js 22+
- pnpm (`npm install -g pnpm`)
- PostgreSQL 16/17 instalado en Windows

## Estructura

```text
frontend/
├── src/             Web pública para reservar citas
└── despliegue/      Configuración del proxy de Cloudflare para ambas webs
admin/
└── src/             Panel de administración y de dueños de barbería
backend/
├── src/
│   ├── domain/          Entidades y reglas de negocio
│   ├── application/     Casos de uso, puertos y DTO
│   ├── infrastructure/  Persistencia e integraciones externas
│   └── api/             HTTP, workers, consola y arranque
├── prisma/          Esquema, migraciones y datos de demostración
├── contratos-api/   Tipos y constantes que usan las tres aplicaciones
└── tests/           Pruebas del backend
```

En la raíz, `railway.json` configura el despliegue del backend en Railway.

## Desarrollo local

Desde la raíz, instala las dependencias con `pnpm install`. Configura
`backend/.env` a partir de `backend/.env.example` y ejecuta
`pnpm --filter backend db:generar` y `pnpm --filter backend db:migrar`.

| Comando | Aplicación |
|---|---|
| `pnpm dev:backend` | API en `http://localhost:3000` |
| `pnpm dev:frontend` | Web de reservas en `http://localhost:5173` |
| `pnpm dev:admin` | Panel en `http://localhost:5174` |

## WhatsApp

### Cómo funciona

1. El cliente escribe cualquier cosa al WhatsApp de la barbería.
2. El bot responde con un botón **Reservar cita**: abre la web con un enlace personal (vale 24 h).
   El enlace ya trae su nombre y su número verificado.
3. Al reservar, le llega la **tarjeta de confirmación** (imagen con el diseño de la barbería)
   con los botones **Confirmar** y **Cancelar cita**.
4. Unas horas antes (`RECORDATORIO_HORAS_ANTES`, 2 por defecto), le llega un **recordatorio**.

### Avisos al barbero y al dueño

Desde el panel se carga el **WhatsApp del dueño** (datos de la barbería) y el **WhatsApp** de cada barbero
(ficha del barbero). Desde el número de la barbería les llega un aviso cuando:

- se crea una cita (al barbero solo las suyas; al dueño todas),
- el cliente la confirma,
- el cliente la cancela (por WhatsApp o desde la web).

Si el barbero o el dueño escriben al número de la barbería, el bot no les ofrece reservar: les confirma que
están registrados para recibir avisos.

**Regla de WhatsApp (importante):** como a los clientes, a ellos solo se les puede escribir libremente
hasta 24 h después de su último mensaje al número de la barbería. Para que los avisos lleguen siempre, crea en
Meta una plantilla de categoría *Utilidad* con 4 variables y pon su nombre en `WHATSAPP_PLANTILLA_EQUIPO`:

```
{{1}}
Cliente: {{2}}
Servicio: {{3}}
Cuándo: {{4}}
```

(`{{1}}` es "Nueva cita", "Cita confirmada por el cliente" o "Cita cancelada por el cliente".)
Sin esa plantilla, el aviso solo llega a quien escribió al número en las últimas 24 h; los demás se registran
en el log como `fuera-de-ventana-sin-plantilla`.

**Reglas de seguridad:**
- Solo el dueño de la reserva (el mismo teléfono) puede confirmarla o cancelarla.
- Nunca se escribe a un número que no haya escrito antes a la barbería, para que nadie use la web para enviar spam.
- Confirmar o cancelar desde la web exige el enlace de gestión que se entrega al crear la reserva.

### Probar sin cuenta de Meta (modo simulado)

Con `WHATSAPP_TOKEN` vacío, los mensajes salen en el log del backend y las tarjetas se guardan en
`backend/almacenamiento/whatsapp-simulado/`. Diseños de tarjeta con datos de ejemplo:
`http://localhost:3000/api/tarjetas/vista-previa?tema=editorial&color=%23AA3355` (solo en desarrollo).

### Conectar un número real

1. En [developers.facebook.com](https://developers.facebook.com) crea una app de tipo **Empresa** y agrega el producto **WhatsApp**.
2. En *WhatsApp > Configuración de la API* copia el **Identificador del número de teléfono** y guárdalo en la
   barbería (`whatsapp_phone_number_id`; para la demo: `WHATSAPP_PHONE_NUMBER_ID` en `.env` y `pnpm --dir backend db:semilla`).
3. Crea un **token permanente** (Configuración del negocio > Usuarios del sistema) con permisos
   `whatsapp_business_messaging` y `whatsapp_business_management` y ponlo en `WHATSAPP_TOKEN`.
4. Copia la **Clave secreta de la app** (Configuración > Básica) en `WHATSAPP_APP_SECRET`.
5. Inventa un texto para `WHATSAPP_TOKEN_VERIFICACION`.
6. En *WhatsApp > Configuración > Webhook* registra `https://TU-DOMINIO/api/whatsapp/webhook` con ese mismo texto
   y suscríbete al campo **messages**. En local hace falta un túnel HTTPS (por ejemplo `cloudflared tunnel --url http://localhost:3000`).
7. (Opcional) Crea en Meta las plantillas de confirmación y recordatorio con 4 variables
   (`{{1}}` nombre, `{{2}}` servicio y barbero, `{{3}}` fecha, `{{4}}` hora) y pon sus nombres en `.env`:
   sin ellas, a quien escribió hace más de 24 h no se le puede enviar nada (regla de WhatsApp).

## Panel de administración

El panel lo usa el equipo de la plataforma para dar de alta barberías y cargar barberos, fotos, servicios y horarios.
La API está en `/api/admin` (detalle en [backend/ARQUITECTURA.md](backend/ARQUITECTURA.md)) y la web del panel está en `admin/`.

Crear el primer administrador (la contraseña se escribe en la terminal y no se muestra):

```
pnpm --dir backend admin:crear
```

Una barbería nueva nace **inactiva** (no se ve en la web). Se activa cuando tiene al menos un barbero y un servicio.

