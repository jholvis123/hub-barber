import type { AjustesWhatsappAdmin, MotorWhatsappAdmin, RespuestaSimuladorWhatsapp, WhatsappAdmin } from "@bar/shared";
import { useId, useState, type FormEvent } from "react";
import { useConexionWhatsapp, useGuardarAjustesWhatsapp, useLiberarNumeroWhatsapp, useSimuladorIaWhatsapp, useSimularWhatsapp, useWhatsapp } from "../../core/consultas/whatsapp";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { AreaTexto, Campo } from "../../ui/componentes/Campo";
import { ConfirmarAccion } from "../../ui/componentes/ConfirmarAccion";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { Tarjeta } from "../../ui/componentes/Tarjeta";
import { AltaMetaWhatsapp } from "./AltaMetaWhatsapp";
import { SeccionIaWhatsapp } from "./SeccionIaWhatsapp";
import { PlantillasMetaWhatsapp } from "./PlantillasMetaWhatsapp";
import { BandejaWhatsapp } from "./BandejaWhatsapp";
import { VistaMensajeWhatsapp } from "./VistaMensajeWhatsapp";

const etiquetas = {
  servicios: "Servicios y precios",
  barberos: "Barberos activos",
  horarios: "Horarios disponibles",
  reservas: "Reservar en el chat",
  cancelaciones: "Cancelar desde el chat",
  avisarCliente: "Avisos al cliente",
  avisarBarbero: "Avisos al barbero",
  avisarDueno: "Avisos al propietario",
} satisfies Record<keyof AjustesWhatsappAdmin["funciones"], string>;
const funciones = ["servicios", "barberos", "horarios", "reservas", "cancelaciones"] as const;
const avisos = ["avisarCliente", "avisarBarbero", "avisarDueno"] as const;
const nombresPlantilla = {
  confirmacion: "Solicitud de confirmación", recordatorio: "Recordatorio",
  cancelacion: "Cancelación", equipo: "Aviso al equipo", cierreCaja: "Cierre de caja",
  sellos: "Sello sumado",
} as const;
const plantillas = ["confirmacion", "recordatorio", "cancelacion", "equipo", "cierreCaja", "sellos"] as const;
const estados = { pendiente: "Pendiente de verificar", verificada: "Acceso al número verificado", expirada: "Credencial vencida",
  revocada: "Desvinculada de BarberHub", suspendida: "Cloud API suspendida temporalmente" };

export function SeccionWhatsapp({ barberiaId }: { barberiaId: string }) {
  const consulta = useWhatsapp(barberiaId);
  if (consulta.isPending) return <Cargando texto="Cargando WhatsApp Business…" />;
  if (consulta.isError) return <ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} />;
  const datos = consulta.data;
  return (
    <section className="flex flex-col gap-4" aria-label="WhatsApp Business">
      <div id="whatsapp-business" className="scroll-mt-4"><Tarjeta titulo="WhatsApp Business" descripcion="Conexión, credencial de servicio y autorización de Meta.">
        <div className="flex flex-wrap items-center gap-2">
          <Insignia tono={datos.estado === "verificada" ? "exito" : "neutro"}>{estados[datos.estado]}</Insignia>
          {datos.numero && <span className="text-sm tabular-nums">{datos.numero}</span>}
        </div>
        {datos.origen === "meta" && <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
          <div><dt>Phone Number ID</dt><dd className="break-all font-mono">{datos.phoneNumberId ?? "—"}</dd></div>
          <div><dt>Messaging Account ID</dt><dd className="break-all font-mono">{datos.wabaId ?? "—"}</dd></div>
        </dl>}
        <AltaMetaWhatsapp key={barberiaId} barberiaId={barberiaId} datos={datos} />
        {datos.estado === "revocada" && datos.phoneNumberId && !datos.desuscripcionPendiente &&
          <LiberarNumeroWhatsapp barberiaId={barberiaId} phoneNumberId={datos.phoneNumberId} numero={datos.numero} />}
        {(datos.origen !== "meta" || (datos.estado === "revocada" && !datos.desuscripcionPendiente)) &&
          <FormularioConexion key={`${barberiaId}:${datos.phoneNumberId}:${datos.verificadaEn}:${datos.estado}`} barberiaId={barberiaId} datos={datos} />}
      </Tarjeta></div>
      <FormularioChatbot key={`${barberiaId}:${JSON.stringify(datos.ajustes)}`} barberiaId={barberiaId} ajustes={datos.ajustes} manual={datos.origen === "manual"} />
      {datos.origen === "meta" && datos.estado === "verificada" &&
        <PlantillasMetaWhatsapp key={`${barberiaId}:${JSON.stringify(datos.ajustes.plantillas)}`} barberiaId={barberiaId} valores={datos.ajustes.plantillas} />}
      <SeccionIaWhatsapp barberiaId={barberiaId} />
      {datos.simuladorDisponible && <SimuladorWhatsapp key={barberiaId} barberiaId={barberiaId} />}
      {datos.numero && datos.estado === "verificada" && <BandejaWhatsapp barberiaId={barberiaId} permiteReiniciarMemoria />}
    </section>
  );
}
function LiberarNumeroWhatsapp({ barberiaId, phoneNumberId, numero }: { barberiaId: string; phoneNumberId: string; numero: string | null }) {
  const liberar = useLiberarNumeroWhatsapp(barberiaId);
  return <div className="mt-4 grid justify-items-start gap-2 rounded-lg border border-linea p-3 text-sm">
    <p>El número está desvinculado, pero sigue reservado para esta barbería. Libéralo si vas a usarlo en otra.</p>
    <ConfirmarAccion titulo="Liberar número de WhatsApp" textoConfirmar="Confirmar liberación"
      mensaje={<>Se liberará {numero ? <strong>{numero}</strong> : "el número"} (Phone Number ID: {phoneNumberId}). Las reservas y conversaciones quedan aquí.
        Luego abre la barbería de destino y verifica el número allí.</>}
      alConfirmar={() => liberar.mutateAsync(phoneNumberId).then(
        () => avisar("Número liberado. Ya puedes verificarlo en la barbería de destino."),
        avisarError,
      )}>
      {(abrir) => <Boton type="button" variante="secundario" onClick={abrir}>Liberar número para otra barbería</Boton>}
    </ConfirmarAccion>
  </div>;
}

function FormularioConexion({ barberiaId, datos }: { barberiaId: string; datos: WhatsappAdmin }) {
  const titulo = useId();
  const mutation = useConexionWhatsapp(barberiaId);
  const [confirmar, setConfirmar] = useState(false);
  const guardar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const form = evento.currentTarget;
    const datos = new FormData(form);
    const fecha = String(datos.get("expiracion") ?? "");
    const token = String(datos.get("token") ?? "").trim();
    const entrada = form.elements.namedItem("token");
    if (entrada instanceof HTMLInputElement) entrada.value = "";
    mutation.mutate({
      phoneNumberId: String(datos.get("phoneNumberId")).trim(),
      wabaId: String(datos.get("wabaId")).trim(),
      numero: String(datos.get("numero")).trim(),
      expiraEn: fecha ? new Date(fecha).toISOString() : null,
      ...(token && { token }),
    }, { onSuccess: () => avisar("Acceso al número verificado"), onError: avisarError, onSettled: () => mutation.reset() });
  };
  return (
    <form method="post" className="mt-4 grid gap-3 border-t border-linea pt-4" aria-labelledby={titulo} onSubmit={guardar}>
      <h3 id={titulo} className="text-sm font-semibold">Verificación manual de Meta</h3>
      <p className="text-xs text-tinta-suave">{datos.credencialGuardada ? "Hay un token cifrado guardado." : "No hay token cifrado guardado; se puede usar una credencial aprovisionada en el servidor."}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Phone Number ID" name="phoneNumberId" defaultValue={datos.phoneNumberId ?? ""} required inputMode="numeric" pattern="[0-9]{5,32}" />
        <Campo etiqueta="Messaging Account ID (WABA)" name="wabaId" defaultValue={datos.wabaId ?? ""} required inputMode="numeric" pattern="[0-9]{5,32}" />
        <Campo etiqueta="Número público en formato internacional" name="numero" defaultValue={datos.numero ?? ""} type="tel" pattern="\+[1-9][0-9]{7,14}" required />
        <Campo etiqueta="Vencimiento de la credencial (opcional)" name="expiracion" type="datetime-local"
          defaultValue={datos.expiraEn ? convertirFechaLocal(datos.expiraEn) : ""} />
      </div>
      <Campo etiqueta="Nuevo token de usuario del sistema de Meta" name="token" type="password"
        autoComplete="new-password" autoCapitalize="none" spellCheck={false} minLength={16} maxLength={4096}
        ayuda="Déjalo vacío para mantener la credencial del mismo número. Utiliza un token de servicio, nunca una contraseña personal." />
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" cargando={mutation.isPending}>Verificar número</Boton>
        {datos.phoneNumberId && datos.estado !== "revocada" && <Boton variante="secundario" type="button" onClick={() => setConfirmar(true)}>Desvincular</Boton>}
      </div>
      {confirmar && (
        <div className="rounded-lg border border-linea bg-papel p-3 text-sm">
          <p className="mb-2">Se detendrán los mensajes de esta conexión. El permiso en Meta se revoca por separado.</p>
          <Boton type="button" variante="secundario" onClick={() => setConfirmar(false)}>Conservar conexión</Boton>{" "}
          <Boton type="button" cargando={mutation.isPending} onClick={() => mutation.mutate(null, {
            onSuccess: () => { setConfirmar(false); avisar("Conexión desvinculada"); }, onError: avisarError,
          })}>Confirmar desvinculación</Boton>
        </div>
      )}
    </form>
  );
}

function convertirFechaLocal(iso: string) {
  const fecha = new Date(iso);
  return new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

function FormularioChatbot({ barberiaId, ajustes, manual }: { barberiaId: string; ajustes: AjustesWhatsappAdmin; manual: boolean }) {
  const titulo = useId();
  const guardar = useGuardarAjustesWhatsapp(barberiaId);
  const [formulario, setFormulario] = useState(ajustes);
  const casilla = (clave: keyof AjustesWhatsappAdmin["funciones"]) => (
    <label key={clave} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border border-linea px-3 text-sm">
      <input type="checkbox" name={clave} checked={formulario.funciones[clave]} className="size-4 accent-acento"
        onChange={(e) => setFormulario({ ...formulario, funciones: { ...formulario.funciones, [clave]: e.target.checked } })} />
      {etiquetas[clave]}
    </label>
  );
  return (
    <Tarjeta>
      <form method="post" className="grid gap-4" aria-labelledby={titulo} onSubmit={(e) => {
        e.preventDefault();
        void guardar.mutateAsync(formulario).then(() => avisar("Configuración de WhatsApp guardada"), avisarError);
      }}>
        <h2 id={titulo} className="font-editorial text-xl"><span id="chatbot-ia" className="scroll-mt-4">Chatbot e inteligencia artificial</span></h2>
        <label className="flex min-h-12 cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="botHabilitado" className="size-4 accent-acento" checked={formulario.botHabilitado !== false}
            onChange={(e) => setFormulario({ ...formulario, botHabilitado: e.target.checked })} />
          Habilitar respuestas automáticas
        </label>
        <label className="flex min-h-12 cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="chatbot" className="size-4 accent-acento" checked={formulario.chatbot}
            onChange={(e) => setFormulario({ ...formulario, chatbot: e.target.checked })} />
          Conversar sobre servicios y reservas en el chat
        </label>
        <fieldset className="grid gap-2 sm:grid-cols-3">
          <legend className="mb-2 text-sm font-semibold">Modalidad de atención</legend>
          {(["automatica", "manual", "mixta"] as const).map((modo) => <label key={modo} className="flex min-h-12 items-center gap-2 text-sm">
            <input type="radio" name="modalidad" value={modo}
              checked={(formulario.atencionHumana ? "manual" : formulario.modalidad ?? "automatica") === modo}
              onChange={() => setFormulario({ ...formulario, modalidad: modo, atencionHumana: false })} />
            {{ automatica: "Automática", manual: "Manual", mixta: "Mixta" }[modo]}
          </label>)}
        </fieldset>
        {formulario.modalidad === "mixta" && <div className="grid gap-1 text-sm">
          <label htmlFor={`${titulo}-pausa`}>Pausa después de una respuesta desde WhatsApp Business</label>
          <select id={`${titulo}-pausa`} name="pausaMinutos" className="rounded-md border border-linea bg-papel p-2"
            value={formulario.pausaMinutos === null ? "" : formulario.pausaMinutos ?? 30}
            onChange={(e) => setFormulario({ ...formulario, pausaMinutos: e.target.value ? Number(e.target.value) as 15 | 30 | 60 : null })}>
            <option value="15">15 minutos</option><option value="30">30 minutos</option><option value="60">60 minutos</option>
            <option value="">Hasta reactivación manual</option>
          </select>
        </div>}
        <p className="text-sm text-tinta-suave">La modalidad manual y las pausas no cambian los avisos de citas. Una atención tomada en la bandeja se devuelve al bot manualmente.</p>
        <AreaTexto etiqueta="Bienvenida del chatbot por reglas" name="bienvenida" maxLength={500} value={formulario.bienvenida}
          ayuda="Si lo dejas vacío, el bot saluda con el nombre de la barbería."
          onChange={(e) => setFormulario({ ...formulario, bienvenida: e.target.value })} />
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">Presentación en WhatsApp</legend>
          <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border border-linea px-3 text-sm">
            <input type="checkbox" name="interactivos" className="size-4 accent-acento" checked={formulario.presentacion?.interactivos ?? true}
              onChange={(e) => setFormulario({ ...formulario, presentacion: {
                imagenes: formulario.presentacion?.imagenes ?? "todas", interactivos: e.target.checked } })} />
            Mostrar botones y listas cuando haya opciones
          </label>
          <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border border-linea px-3 text-sm">
            <input type="checkbox" name="imagenes" className="size-4 accent-acento"
              checked={(formulario.presentacion?.imagenes ?? "todas") === "todas"}
              onChange={(e) => setFormulario({ ...formulario, presentacion: {
                interactivos: formulario.presentacion?.interactivos ?? true, imagenes: e.target.checked ? "todas" : "tarjeta" } })} />
            Mostrar fotos del local y de los servicios
          </label>
          <label className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border border-linea px-3 text-sm sm:col-span-2">
            <input type="checkbox" name="reservarEnChat" className="size-4 accent-acento" checked={formulario.reservarEnChat !== false}
              onChange={(e) => setFormulario({ ...formulario, reservarEnChat: e.target.checked })} />
            Permitir reservas nuevas dentro del chat
          </label>
          <p className="text-sm text-tinta-suave sm:col-span-2">El cliente siempre puede escribir. La web se ofrece si la pide o si el chatbot está desactivado.</p>
          <label className="flex min-h-12 items-center gap-2 rounded-lg border border-linea px-3 text-sm sm:col-span-2">
            <input type="checkbox" name="transcribirVoz" className="size-4 accent-acento" checked={formulario.transcribirVoz === true}
              onChange={(e) => setFormulario({ ...formulario, transcribirVoz: e.target.checked })} />
            Transcribir notas de voz con Groq (requiere credencial independiente en el servidor y autorización para enviar audio)
          </label>
        </fieldset>
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">Opciones del cliente</legend>
          {funciones.map(casilla)}
        </fieldset>
        <fieldset id="plantillas-notificaciones" className="grid scroll-mt-4 gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">Plantillas y notificaciones</legend>
          {avisos.map(casilla)}
          <label className="flex min-h-12 items-center gap-2 rounded-lg border border-linea px-3 text-sm">
            <input type="checkbox" name="recordatorios" checked={formulario.recordatorios !== false}
              onChange={(e) => setFormulario({ ...formulario, recordatorios: e.target.checked })} />
            Recordatorios de citas
          </label>
          <Campo etiqueta="Horas de anticipación del recordatorio" type="number" name="horasRecordatorio" min={1} max={168}
            value={formulario.horasRecordatorio ?? ""} ayuda="Vacío usa el plazo general. Aplica a las nuevas programaciones."
            onChange={(e) => setFormulario({ ...formulario, horasRecordatorio: e.target.value ? e.target.valueAsNumber : null })} />
        </fieldset>
        {manual && <details className="rounded-lg border border-linea p-3">
          <summary className="cursor-pointer text-sm font-semibold">Plantillas aprobadas por Meta</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Idioma de las plantillas" name="idioma" value={formulario.plantillas.idioma} required pattern="[a-z]{2,3}(_[A-Z]{2})?"
              onChange={(e) => setFormulario({ ...formulario, plantillas: { ...formulario.plantillas, idioma: e.target.value } })} />
            {plantillas.map((clave) => <Campo key={clave} etiqueta={nombresPlantilla[clave]} name={clave} maxLength={128}
              pattern="[a-z0-9_]+" value={formulario.plantillas[clave] ?? ""}
              onChange={(e) => setFormulario({ ...formulario, plantillas: { ...formulario.plantillas, [clave]: e.target.value || null } })} />)}
          </div>
        </details>}
        <Boton type="submit" cargando={guardar.isPending} className="justify-self-start">Guardar configuración</Boton>
      </form>
    </Tarjeta>
  );
}

const motores = { reglas: "Reglas programadas", deepseek: "DeepSeek", openai: "OpenAI" } as const;
const opcionesMotor = ["reglas", "deepseek", "openai"] as const;
const avisosFallback = {
  "sin-credencial": "Proveedor sin credencial",
  limite: "Límite de uso o de entrada",
  "sin-interpretacion": "Interpretación no concluyente",
  "error-proveedor": "Respuesta no válida o fallo del proveedor",
};
const usd = new Intl.NumberFormat("es", { style: "currency", currency: "USD", maximumFractionDigits: 6 });

function SimuladorWhatsapp({ barberiaId }: { barberiaId: string }) {
  const titulo = useId();
  const simular = useSimularWhatsapp(barberiaId);
  const ia = useSimuladorIaWhatsapp(barberiaId);
  const [motor, setMotor] = useState<MotorWhatsappAdmin>("reglas");
  const [sesion, setSesion] = useState(() => crypto.randomUUID());
  const [texto, setTexto] = useState("");
  const [mensajes, setMensajes] = useState<{ texto: string; respuesta: RespuestaSimuladorWhatsapp }[]>([]);
  const reiniciar = () => { setSesion(crypto.randomUUID()); setMensajes([]); setTexto(""); };
  return (
    <Tarjeta titulo="Simulador local" descripcion="Las citas se guardan en la agenda local. Los modos con IA pueden consumir tokens; ninguno envía WhatsApp.">
      <fieldset disabled={simular.isPending} className="mb-3 flex flex-wrap gap-2">
        <legend className="mb-2 text-sm font-semibold">Motor de la conversación</legend>
        {opcionesMotor.map((valor) => (
          <label key={valor} className="flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border border-linea px-3 text-sm">
            <input className="accent-acento" type="radio" name={`${titulo}-motor`} checked={motor === valor}
              onChange={() => { setMotor(valor); reiniciar(); }} />
            {motores[valor]}
          </label>
        ))}
      </fieldset>
      <p className="mb-3 text-xs text-tinta-suave" role="status">
        {motor === "reglas" ? "Los comandos conocidos no consumen tokens."
          : ia.data?.proveedores[motor].disponible ? `${ia.data.proveedores[motor].modelo} · solo interpreta mensajes no reconocidos por las reglas.`
          : "No se confirmó una credencial para este proveedor. Si falta, el chat responde con reglas."}
        {" "}Cambiar de motor inicia una conversación nueva.
      </p>
      <div role="log" aria-label="Conversación de prueba" tabIndex={0} className="mb-3 grid max-h-80 gap-3 overflow-auto rounded-xl border border-linea bg-papel p-3 text-sm">
        {mensajes.length === 0 && <p className="text-tinta-suave">Activa y guarda el chatbot. Luego escribe «hola» para empezar.</p>}
        {mensajes.map((m, i) => <div key={i} className="grid gap-2">
          <p className="max-w-[85%] whitespace-pre-wrap break-words justify-self-end rounded-lg bg-acento-suave px-3 py-2">{m.texto}</p>
          <div className="max-w-[92%] break-words justify-self-start rounded-lg border border-linea bg-tarjeta px-3 py-2">
            <p className="mb-1 text-xs text-tinta-suave">{motores[m.respuesta.motor]}{m.respuesta.fallback && ` · ${avisosFallback[m.respuesta.fallback]}`}</p>
            <VistaMensajeWhatsapp texto={m.respuesta.texto} vista={m.respuesta.vista} />
          </div>
        </div>)}
      </div>
      <form className="grid gap-2" aria-labelledby={titulo} onSubmit={(e) => {
        e.preventDefault();
        const entrada = texto.trim();
        if (!entrada || simular.isPending) return;
        simular.mutate({ sesion, texto: entrada, motor }, {
          onSuccess: (r) => {
            setMensajes((previo) => [...previo.slice(-29), { texto: entrada, respuesta: r }]);
            setTexto("");
          },
          onError: avisarError,
        });
      }}>
        <span id={titulo} className="sr-only">Enviar al simulador</span>
        <Campo etiqueta="Mensaje de prueba" name="mensaje" required maxLength={500} readOnly={simular.isPending} value={texto} onChange={(e) => setTexto(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Boton type="submit" cargando={simular.isPending}>Enviar</Boton>
          <Boton type="button" variante="secundario" disabled={simular.isPending} onClick={reiniciar}>Nueva conversación</Boton>
        </div>
      </form>
      {ia.data && (
        <details className="mt-4 rounded-lg border border-linea px-3 py-2 text-sm">
          <summary className="cursor-pointer font-semibold">Consumo de IA de la barbería · {ia.data.dia} UTC</summary>
          <p className="my-2 text-xs text-tinta-suave">
            Cupo diario compartido: {ia.data.limites.solicitudes} solicitudes y {ia.data.limites.tokens} tokens.
            El costo es una estimación sobre el uso medido.
          </p>
          {ia.data.consumo.length === 0 && <p>Sin consumo registrado.</p>}
          {ia.data.consumo.map((uso) => <p key={uso.proveedor} className="mt-1">
            {motores[uso.proveedor]}: {uso.solicitudes} solicitudes, {uso.entrada} tokens de entrada y {uso.salida} de salida;
            {` ${uso.fallos} fallos, ${uso.reservados} tokens reservados, ${usd.format(uso.costoEstimadoUsd)} estimados.`}
          </p>)}
        </details>
      )}
    </Tarjeta>
  );
}
