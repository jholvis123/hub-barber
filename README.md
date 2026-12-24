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

### «Síguenos en nuestras redes»

Cuando una cita queda confirmada (en el chat, con el botón **Confirmar**, desde el panel o al aprobar el adelanto),
unos 15 segundos después el bot le manda al cliente un segundo mensaje invitándolo a seguir las redes de la barbería.

- Las redes se cargan en el panel, en la **Ficha del bot** (Instagram, TikTok, Facebook). El interruptor
  **Invitar a seguir nuestras redes** viene activado y se puede apagar.
- La frase la escribe la IA de la barbería (si tiene una aprobada para WhatsApp), con el nombre del cliente y el
  servicio, en el tono configurado. Si no hay IA, falla o devuelve algo con enlaces, usuarios o cifras, se envía
  un texto fijo.
- Los enlaces los arma siempre el sistema con los datos de la ficha, nunca la IA.
- El mensaje lleva arriba la **tarjeta «Síguenos en redes»**: una imagen con el nombre y el color de marca de la
  barbería y una columna con el ícono de cada red cargada (1 a 3). WhatsApp no deja tocar partes de una imagen, así
  que debajo va el botón **Ver nuestras redes**, que abre `/<slug>/redes` en la web: la misma tarjeta, con cada
  ícono abriendo su red. Si la imagen no se puede generar, se envían los enlaces en texto.
- Como mucho una invitación cada 30 días por cliente y barbería (`clientes.redes_invitado_en`).
- Solo se envía dentro de la ventana de 24 h de WhatsApp: no usa plantilla pagada.

### Recordatorio mensual de redes

El día 1 de cada mes, desde las 10:00 de la barbería, el bot les escribe a los clientes que no reservaron el mes
anterior: «¡Hola Juan! ¿Qué tal? No te olvides de seguir a Filo Barber en redes…», con la tarjeta «Síguenos en
redes» arriba y tres botones: **Ver nuestras redes** (`/<slug>/redes`), **Reservar cita** (`/<slug>`) y
**No recibir más**.

- Es una plantilla de **Marketing** de WhatsApp: Meta cobra cada envío. Por eso viene **apagado**; el dueño lo
  enciende en la Ficha del bot (**Recordatorio mensual**), donde ve cuántos clientes lo recibirían y cuántos
  pidieron no recibir más.
- La plantilla («Recordatorio de redes») se envía a revisión y se asocia en la sección WhatsApp del panel, como las
  demás. En el número compartido se configura con `WHATSAPP_PLANTILLA_REDES`. Debe tener: imagen arriba, cuerpo con
  `{{1}}` (nombre o «de nuevo») y `{{2}}` (barbería), dos botones de enlace a `URL_FRONTEND/{{1}}` y una respuesta
  rápida «No recibir más», en ese orden. Sin plantilla asociada no se envía nada.
- Lo reciben quienes vinieron alguna vez y no tienen citas (no canceladas) desde el día 1 del mes pasado ni cita
  próxima. No lo recibe quien tocó **No recibir más** (`clientes.redes_baja_en`; tampoco vuelve a recibir la
  invitación tras confirmar) ni quien recibió algo de redes en los últimos 25 días.
- Cada cliente se marca antes de enviarle: si la tarea se repite, nadie recibe dos.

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

### Probar con el número de Meta

Consulta [WhatsApp Cloud API: prueba local y webhook](backend/WHATSAPP-PRUEBA.md) para configurar
las credenciales de prueba y comprobar el flujo WhatsApp → web → confirmación.

## Panel de administración

El panel lo usa el equipo de la plataforma para dar de alta barberías y cargar barberos, fotos, servicios y horarios.
La API está en `/api/admin` (detalle en [backend/ARQUITECTURA.md](backend/ARQUITECTURA.md)) y la web del panel está en `admin/`.

Crear el primer administrador (la contraseña se escribe en la terminal y no se muestra):

```
pnpm --dir backend admin:crear
```

Una barbería nueva nace **inactiva** (no se ve en la web). Se activa cuando tiene al menos un barbero y un servicio.


### Caja del día

- Arriba, lo cobrado hoy (efectivo y QR), los adelantos aprobados hoy y lo que falta cobrar de la agenda, haya o no
  caja abierta. Con la caja abierta, además, el efectivo que debe haber.
- Lo cobrado hoy sin caja abierta se avisa y entra en la caja al abrirla (los registros rápidos sin caja, de cualquier día).
- «Por barbero»: servicios hechos, los que le faltan, lo cobrado y la comisión que suma hoy.
- «Agenda de hoy» con filtros: cobrada, registro rápido, por cobrar, por atender o no vino.

### Mi trabajo (panel del barbero)

El barbero ve, para hoy, la semana o el periodo de pago:
- cuánto le toca, lo cobrado en efectivo y por QR, y cuántas citas le faltan atender;
- lo hecho por tipo de servicio (cuántos, cuántos por registro rápido y cuánto ganó con cada uno);
- la lista servicio por servicio, con su cliente (o «Cliente de paso»), si fue registro rápido, el método de pago, el
  adelanto y lo que le toca.

Al tocar un servicio, ve el precio, el descuento, lo que pagó el cliente, su porcentaje, lo que perdió por una devolución
y lo que le toca. En «Mis pagos», además del total, aparece el periodo por tipo de servicio. Ruta: `GET /api/admin/mi-trabajo?rango=hoy|semana|periodo`
(solo el barbero, con el permiso «verGananciasPropias»).

### Despedida del bot

Cuando el cliente solo agradece o se despide («gracias, son muy chéveres», «mil gracias, nos vemos»), el bot contesta una
vez según la hora del local («¡Gracias a ti, Juan! Que tengas una buena noche. 👋») y no lo pasa al equipo. Durante las
12 horas siguientes, otro «gracias», un «ok», un emoji o un sticker no reciben respuesta. Si el cliente pide algo, el bot
vuelve a atender. Un agradecimiento con una pregunta o un reclamo («gracias, ¿mañana hay hora?») se atiende como siempre.

### Tarjeta de sellos en WhatsApp

Al sumar un sello, el cliente recibe la tarjeta como imagen (negro y dorado, el último lugar es el premio) con el texto
debajo y el botón «Reservar mi cita». La imagen no lleva el nombre ni el teléfono del cliente. Si la barbería apagó las
imágenes del bot, o no se puede dibujar, va solo el texto. Fuera de las 24 h se usa la plantilla, como antes.

### Registro rápido (cliente sin cita)

Para un cliente que llegó sin reserva y ya fue atendido. Solo el dueño (y el superadmin).

- **Panel**: botón «Registro rápido» → servicio, cuánto pagó y con quién → Guardar.
- **WhatsApp del dueño** (texto o audio): «registra un corte de 30 Bs de Diego». Si falta algo, el bot lo pregunta en
  orden (servicio, monto, barbero) con listas para tocar, y guarda solo al tocar «Registrar».
- Se guarda el monto que se dice, aunque no sea el precio de lista (sin descuento). La comisión sale del acuerdo del
  barbero sobre ese monto y aparece en Pagos del equipo y en su «Mis pagos».
- Va como «cliente de paso»: sin teléfono, no suma sellos, no recibe mensajes y no sale en Clientes.
- No bloquea ni revisa horarios. Si la caja está cerrada, el cobro entra en la próxima que se abra.

### Eliminar

Servicios, barberos, barberías, dueños y cuentas del panel tienen **Eliminar**, siempre con confirmación.

- **Sin historial** (nunca tuvo citas, cobros ni pagos): se borra.
- **Con historial**: se archiva. Desaparece del panel, de la web y del bot, pero sus citas, caja, cobros y pagos se
  conservan y lo siguen nombrando. Columnas `eliminado_en` / `eliminada_en`.
- **Barbero**: no hace falta desactivarlo antes. Si tiene citas próximas, primero hay que pasarlas a otro barbero o
  cancelarlas. Al eliminarlo pierde su acceso al panel.
- **Sueldo al dar de baja**: si un barbero con sueldo (o sueldo + %) se desactiva o elimina a mitad del periodo, sigue
  en Pagos del equipo y su sueldo se cuenta hasta ese día (con «sueldo proporcional»; si no, el periodo entero).
- **Barbería** (solo el superadmin): hay que escribir su nombre exacto. Con historial, su equipo pierde el acceso, se
  desconecta su WhatsApp y su enlace queda libre para otra barbería.
- **Dueños y cuentas del panel**: se borra la cuenta y se cierran sus sesiones; lo que hizo queda en la actividad.
  La ficha de un barbero no se toca al borrar su cuenta.
