# Diagnóstico del WhatsApp real de TESTEANDO

Identificadores: número `1505885722610919`, cuenta de WhatsApp `1646725088513223`, barbería `c4f14fc4-3f12-406d-a64a-518fff029b32`. Callback esperado: `https://hub-barber.pages.dev/api/whatsapp/webhook`.

Usa el proyecto, servicio de la API y entorno de producción autorizados. Anota el commit desplegado y una hora **UTC** distinta para cada prueba. No copies tokens, firmas, teléfonos personales, cuerpos de webhook ni cookies a tickets o chats.

## 1. Enviar directamente desde Railway

Esto aísla la credencial, el acceso al número y la salida a Graph de la recepción y del motor. El destinatario autorizado debe haber escrito **al mismo número comercial** en las últimas 24 horas. Si la ventana venció, envía un mensaje nuevo desde el teléfono personal antes de esta prueba.

Con la CLI de Railway autenticada, sustituye los tres valores entre `<…>`:

```sh
railway ssh --project '<ID_PROYECTO>' --service '<SERVICIO_API>' --environment '<ENTORNO_PRODUCCION>'
```

Una vez dentro del contenedor, pega el bloque. Teclea el número personal en formato internacional (por ejemplo, `+591…`) cuando lo pida; la entrada no se muestra. Se hace **un solo envío** con la variable dedicada exacta.

```sh
(
  set +x
  tty_anterior=$(stty -g) || exit 1
  trap 'stty "$tty_anterior"' EXIT
  printf 'Número personal autorizado, en formato internacional: ' >&2
  stty -echo
  IFS= read -r destino || exit 1
  stty "$tty_anterior"
  printf '\n' >&2
  DESTINO_PRUEBA="$destino" node --input-type=module <<'JS'
const token = process.env.WHATSAPP_CONN_1505885722610919?.trim();
const version = process.env.WHATSAPP_VERSION_API ?? 'v25.0';
const destino = process.env.DESTINO_PRUEBA;
const resultado = (http, codigoMeta, entrega) =>
  console.log(JSON.stringify({ http, codigoMeta, entrega }));

if (!token || !/^v\d+\.\d+$/.test(version) || !/^\+[1-9]\d{5,14}$/.test(destino ?? '')) {
  resultado(null, null, 'no_ejecutada_configuracion_o_destino_invalido');
  process.exitCode = 1;
} else {
  try {
    const respuesta = await fetch(`https://graph.facebook.com/${version}/1505885722610919/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: destino.slice(1),
        type: 'text',
        text: { body: `BarberHub: prueba directa ${new Date().toISOString()}` },
      }),
    });
    const datos = await respuesta.json().catch(() => null);
    const estado = !respuesta.ok ? 'rechazada_por_graph'
      : datos?.messages?.[0]?.id ? 'aceptada_entrega_pendiente' : 'respuesta_sin_confirmacion';
    resultado(respuesta.status, datos?.error?.code ?? null, estado);
  } catch {
    resultado(null, null, 'sin_respuesta_http_entrega_desconocida');
  }
}
JS
)
```

**Entrega:** confirma en el teléfono si llega el texto marcado `BarberHub: prueba directa`, con la hora UTC del intento. Si los diagnósticos de Meta muestran el estado saliente correlacionado con ese envío, `delivered` confirma entrega, `sent` no, y `failed` indica fallo: registra su código, incluso si el POST fue `200`. Si no hay confirmación por ninguno de los dos lados, reporta **entrega desconocida**. El código del repositorio revisado no persiste los `statuses`; tampoco registra en el historial del bot este envío directo. Después de un timeout, comprueba el teléfono antes de repetir.

## 2. Verificar suscripción, callback y POST entrante

En el [Explorador de Graph API](https://developers.facebook.com/tools/explorer/), selecciona la app **HUB-BARBER** y la versión de Graph del servicio. Usa una credencial ya autorizada para administrar esa cuenta (`whatsapp_business_management`), sin copiarla del explorador. Ejecuta estas dos solicitudes **GET**:

```text
/1646725088513223/subscribed_apps
/1505885722610919?fields=webhook_configuration
```

1. En la primera respuesta, busca el **App ID exacto** de HUB-BARBER en `data[].whatsapp_business_api_data.id`. Si hay paginación, revisa todas las páginas antes de concluir que no figura. Un error de permisos deja la suscripción sin verificar. En la fila de esa app revisa `override_callback_uri`.
2. En la segunda, comprueba `webhook_configuration`: para `messages`, el callback efectivo es `phone_number` → alternativo de la cuenta → `application`, en ese orden. Contrástalo con el callback esperado y con el campo `messages` habilitado en Meta Developers. Registra también la versión del **campo de webhook** mostrada en Meta; no tiene por qué coincidir con `WHATSAPP_VERSION_API`, que el backend usa para las solicitudes salientes.

Desde el equipo con la CLI de Railway, abre dos terminales. Sustituye los mismos tres valores en cada comando; ambos quedan en seguimiento en vivo:

```sh
railway logs --project '<ID_PROYECTO>' --service '<SERVICIO_API>' --environment '<ENTORNO_PRODUCCION>' \
  --http --method POST --path /api/whatsapp/webhook
```

```sh
railway logs --project '<ID_PROYECTO>' --service '<SERVICIO_API>' --environment '<ENTORNO_PRODUCCION>'
```

Haz los intentos por separado:

- **Evento artificial de Meta:** en Meta Developers → WhatsApp → Configuración → Webhooks, pulsa **Test** en `messages`. Anota hora y resultado HTTP. La muestra comprueba la ruta a la que Meta envió el test; puede usar IDs ficticios y no demuestra la suscripción ni el funcionamiento del número real.
- **Evento real de cliente:** desde tu WhatsApp personal, escribe un `Hola` **nuevo** al número comercial. Anota hora y correlaciona el POST con la entrega en Meta o, si los logs desplegados lo permiten, con el ID de mensaje del evento **solo internamente**. Confirma que viene en `value.messages[]`, con `entry[].id` igual a la cuenta y `value.metadata.phone_number_id` igual al ID del número. Registra únicamente si `from` y `from_user_id` están presentes. Un POST de `value.statuses[]` puede coincidir en el tiempo: es un estado saliente, no el `Hola`. Si solo coinciden las horas, marca la correlación como pendiente.

Si Meta registra un intento al callback esperado y Railway no muestra POST, revisa el resultado en Meta, los registros disponibles de Cloudflare y si el Worker apunta al servicio/entorno de Railway que estás observando. Si el POST aparece con `401`, verifica que la app de Meta que firma corresponde al `WHATSAPP_APP_SECRET` del servicio, y que el proxy conserva cuerpo y cabecera. Un `200` acredita recepción HTTP; busca además validación, clasificación y resultado del bot.

## 3. Verificar ajustes y recorrido en TESTEANDO

En el panel de producción, entra como superadmin o dueño autorizado. Abre **Barberías → TESTEANDO → Datos → WhatsApp Business** y recarga antes de comprobar los valores. Para una lectura explícita de lo persistido, en la consola de desarrollador de la pestaña autenticada de `https://hub-barber-panel.pages.dev`, ejecuta:

```js
{
  const respuesta = await fetch('/api/admin/barberias/c4f14fc4-3f12-406d-a64a-518fff029b32/whatsapp', {
    headers: { 'x-panel': '1' }, cache: 'no-store',
  });
  if (!respuesta.ok) {
    console.log({ http: respuesta.status });
  } else {
    const datos = await respuesta.json();
    const funciones = datos.ajustes?.funciones;
    console.log({
      http: respuesta.status, estado: datos.estado, origen: datos.origen,
      phoneNumberId: datos.phoneNumberId, wabaId: datos.wabaId, expiraEn: datos.expiraEn,
      chatbot: datos.ajustes?.chatbot, bienvenidaPersonalizada: Boolean(datos.ajustes?.bienvenida?.trim()),
      servicios: funciones?.servicios, barberos: funciones?.barberos, horarios: funciones?.horarios,
    });
  }
}
```

Espera conexión `verificada`, origen `manual`, los IDs indicados arriba, `chatbot: true` y las tres funciones activas. Comprueba también que la barbería esté activa y haya al menos un servicio activo, un barbero asignado y disponibilidad. Asegúrate de que el teléfono personal no figure como dueño ni barbero de TESTEANDO. Si el panel y el callback apuntan a distintos servicios o bases, esta lectura no prueba los ajustes del receptor.

1. Envía `Hola` y espera la bienvenida. Envía `servicios`, `barberos` y `horarios`, uno por uno y esperando cada respuesta. En `horarios`, elige el servicio, el barbero y la fecha que el bot solicite. Detente al ver los turnos.
2. Por cada intento, relaciona el resultado de aplicación con el mensaje entrante. En el código revisado, `Mensaje de WhatsApp atendido` con `conversacion-atendida` ocurre **después** de que Graph acepte el envío y el backend registre el saliente. Si ves `No se pudo atender el mensaje de WhatsApp` con `ErrorWhatsapp`, el bot sí llamó a Graph y Graph rechazó la solicitud: reporta `estadoHttp`, `codigoMeta` y `subcodigoMeta` si existen. Un fallo anterior a Graph puede registrar el mismo texto sin `ErrorWhatsapp`; revisa la etapa y el tipo de error. La aceptación de Graph nunca equivale a entrega.
3. Si no llega un evento real, puedes aislar el motor con `pnpm --filter backend exec vitest run tests/unitarios/bot-whatsapp` desde el checkout del commit desplegado. Usa el simulador **solo** en una instancia de desarrollo con base local si quieres repetir el recorrido manualmente. El simulador no llama a Meta; no lo habilites en producción.

### Lectura de los resultados

| Evidencia | Punto del fallo |
|---|---|
| Envío directo rechazado por Graph | Salida: usa el código de Meta para distinguir token, permisos, ventana u otro rechazo. |
| Envío directo entregado, test de Meta llega, `Hola` real no llega | Suscripción o enrutamiento del tráfico real. Comprueba App ID, número destinatario, callback efectivo y diagnóstico de entrega de Meta. |
| Evento real firmado llega con solo `from_user_id`, sin `from` | El mapeador revisado lo descarta antes del motor. Si el commit desplegado mantiene esa lógica, el arreglo es soportar BSUID en recepción y respuesta. |
| Evento real llega y aparece `barberia-desconocida` | Resolución del número: compara el ID del evento con la conexión activa y la base que usa el webhook. |
| Evento real llega y aparece `duplicado` | Estás viendo una reentrega. Busca el primer intento de ese mensaje y prueba luego con uno nuevo. |
| Entrada procesada, respuesta distinta a la esperada o fallo antes de Graph | Revisa persistencia, ajustes, catálogo y etapa del motor; no atribuyas el fallo a Graph sin evidencia de una llamada. |
| El bot obtuvo aceptación de Graph y el teléfono no recibió el mensaje | Revisa la entrega saliente en Meta (`sent`, `delivered`, `failed`) y su código. |

Fuentes: [Railway SSH](https://docs.railway.com/cli/ssh), [logs de Railway](https://docs.railway.com/cli/logs), [suscripciones de Meta](https://developers.facebook.com/documentation/business-messaging/whatsapp/reference/whatsapp-business-account/subscribed-apps-api), [callbacks alternativos](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/override) y [estados de mensajes](https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/reference/messages/status).
