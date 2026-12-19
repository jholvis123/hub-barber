import type { AjustesWhatsappAdmin, WhatsappAdmin } from "@bar/shared";
import { useId, useState, type FormEvent } from "react";
import { useConexionWhatsapp, useGuardarAjustesWhatsapp, useSimularWhatsapp, useWhatsapp } from "../../core/consultas/whatsapp";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { AreaTexto, Campo } from "../../ui/componentes/Campo";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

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
} as const;
const plantillas = ["confirmacion", "recordatorio", "cancelacion", "equipo", "cierreCaja"] as const;
const estados = { pendiente: "Pendiente de verificar", verificada: "Acceso al número verificado", expirada: "Credencial vencida", revocada: "Desvinculada de BarberHub" };

export function SeccionWhatsapp({ barberiaId, administrarConexion = false }: { barberiaId: string; administrarConexion?: boolean }) {
  const consulta = useWhatsapp(barberiaId);
  if (consulta.isPending) return <Cargando texto="Cargando WhatsApp Business…" />;
  if (consulta.isError) return <ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} />;
  const datos = consulta.data;
  return (
    <section className="flex flex-col gap-4" aria-label="WhatsApp Business">
      <Tarjeta titulo="WhatsApp Business" descripcion="Conecta el número de tu barbería y elige cómo se atienden las reservas por chat.">
        <div className="flex flex-wrap items-center gap-2">
          <Insignia tono={datos.estado === "verificada" ? "exito" : "neutro"}>{estados[datos.estado]}</Insignia>
          {datos.numero && <span className="text-sm tabular-nums">{datos.numero}</span>}
        </div>
        {!administrarConexion && <p className="mt-3 text-sm text-tinta-suave">Por ahora el equipo de BarberHub verifica la conexión. La autorización desde este panel estará disponible cuando se habilite Embedded Signup.</p>}
        {administrarConexion && <FormularioConexion key={`${barberiaId}:${datos.verificadaEn}:${datos.estado}`} barberiaId={barberiaId} datos={datos} />}
      </Tarjeta>
      <FormularioChatbot key={`${barberiaId}:${JSON.stringify(datos.ajustes)}`} barberiaId={barberiaId} ajustes={datos.ajustes} />
      {datos.simuladorDisponible && <SimuladorWhatsapp key={barberiaId} barberiaId={barberiaId} />}
    </section>
  );
}

function FormularioConexion({ barberiaId, datos }: { barberiaId: string; datos: WhatsappAdmin }) {
  const titulo = useId();
  const mutation = useConexionWhatsapp(barberiaId);
  const [confirmar, setConfirmar] = useState(false);
  const guardar = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    const datos = new FormData(evento.currentTarget);
    const fecha = String(datos.get("expiracion") ?? "");
    mutation.mutate({
      phoneNumberId: String(datos.get("phoneNumberId")).trim(),
      wabaId: String(datos.get("wabaId")).trim(),
      numero: String(datos.get("numero")).trim(),
      expiraEn: fecha ? new Date(fecha).toISOString() : null,
    }, { onSuccess: () => avisar("Acceso al número verificado"), onError: avisarError });
  };
  return (
    <form className="mt-4 grid gap-3 border-t border-linea pt-4" aria-labelledby={titulo} onSubmit={guardar}>
      <h3 id={titulo} className="text-sm font-semibold">Verificación manual de Meta</h3>
      <p className="text-xs text-tinta-suave">El token se aprovisiona en el servidor para esta barbería y este número. No lo pegues en el panel.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Campo etiqueta="Phone Number ID" name="phoneNumberId" defaultValue={datos.phoneNumberId ?? ""} required inputMode="numeric" pattern="[0-9]{5,32}" />
        <Campo etiqueta="ID de cuenta de WhatsApp Business (WABA)" name="wabaId" defaultValue={datos.wabaId ?? ""} required inputMode="numeric" pattern="[0-9]{5,32}" />
        <Campo etiqueta="Número público en formato internacional" name="numero" defaultValue={datos.numero ?? ""} type="tel" pattern="\+[1-9][0-9]{7,14}" required />
        <Campo etiqueta="Vencimiento de la credencial (opcional)" name="expiracion" type="datetime-local"
          defaultValue={datos.expiraEn ? convertirFechaLocal(datos.expiraEn) : ""} />
      </div>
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

function FormularioChatbot({ barberiaId, ajustes }: { barberiaId: string; ajustes: AjustesWhatsappAdmin }) {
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
      <form className="grid gap-4" aria-labelledby={titulo} onSubmit={(e) => {
        e.preventDefault();
        guardar.mutate(formulario, { onSuccess: () => avisar("Configuración de WhatsApp guardada"), onError: avisarError });
      }}>
        <h3 id={titulo} className="font-editorial text-xl">Chatbot y avisos</h3>
        <label className="flex min-h-12 cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="chatbot" className="size-4 accent-acento" checked={formulario.chatbot}
            onChange={(e) => setFormulario({ ...formulario, chatbot: e.target.checked })} />
          Activar atención por chat
        </label>
        <AreaTexto etiqueta="Mensaje de bienvenida" name="bienvenida" maxLength={500} value={formulario.bienvenida}
          ayuda="Si lo dejas vacío, el bot saluda con el nombre de la barbería."
          onChange={(e) => setFormulario({ ...formulario, bienvenida: e.target.value })} />
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">Opciones del cliente</legend>
          {funciones.map(casilla)}
        </fieldset>
        <fieldset className="grid gap-2 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">Notificaciones automáticas</legend>
          {avisos.map(casilla)}
        </fieldset>
        <details className="rounded-lg border border-linea p-3">
          <summary className="cursor-pointer text-sm font-semibold">Plantillas aprobadas por Meta</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Campo etiqueta="Idioma de las plantillas" name="idioma" value={formulario.plantillas.idioma} required pattern="[a-z]{2,3}(_[A-Z]{2})?"
              onChange={(e) => setFormulario({ ...formulario, plantillas: { ...formulario.plantillas, idioma: e.target.value } })} />
            {plantillas.map((clave) => <Campo key={clave} etiqueta={nombresPlantilla[clave]} name={clave} maxLength={128}
              pattern="[a-z0-9_]+" value={formulario.plantillas[clave] ?? ""}
              onChange={(e) => setFormulario({ ...formulario, plantillas: { ...formulario.plantillas, [clave]: e.target.value || null } })} />)}
          </div>
        </details>
        <Boton type="submit" cargando={guardar.isPending} className="justify-self-start">Guardar configuración</Boton>
      </form>
    </Tarjeta>
  );
}

function SimuladorWhatsapp({ barberiaId }: { barberiaId: string }) {
  const titulo = useId();
  const simular = useSimularWhatsapp(barberiaId);
  const [sesion, setSesion] = useState(() => crypto.randomUUID());
  const [texto, setTexto] = useState("");
  const [mensajes, setMensajes] = useState<{ texto: string; respuesta: string }[]>([]);
  return (
    <Tarjeta titulo="Simulador local" descripcion="No envía WhatsApp. Las citas de prueba se guardan en la agenda local con un cliente ficticio.">
      <div role="log" aria-label="Conversación de prueba" tabIndex={0} className="mb-3 grid max-h-80 gap-3 overflow-auto rounded-xl border border-linea bg-papel p-3 text-sm">
        {mensajes.length === 0 && <p className="text-tinta-suave">Activa y guarda el chatbot. Luego escribe «hola» para empezar.</p>}
        {mensajes.map((m, i) => <div key={i} className="grid gap-2">
          <p className="max-w-[85%] whitespace-pre-wrap break-words justify-self-end rounded-lg bg-acento-suave px-3 py-2">{m.texto}</p>
          <p className="max-w-[92%] whitespace-pre-wrap break-words justify-self-start rounded-lg border border-linea bg-tarjeta px-3 py-2">{m.respuesta}</p>
        </div>)}
      </div>
      <form className="grid gap-2" aria-labelledby={titulo} onSubmit={(e) => {
        e.preventDefault();
        const entrada = texto.trim();
        if (!entrada || simular.isPending) return;
        simular.mutate({ sesion, texto: entrada }, {
          onSuccess: (r) => {
            setMensajes((previo) => [...previo.slice(-29), { texto: entrada, respuesta: r.texto }]);
            setTexto("");
          },
          onError: avisarError,
        });
      }}>
        <span id={titulo} className="sr-only">Enviar al simulador</span>
        <Campo etiqueta="Mensaje de prueba" name="mensaje" required maxLength={500} readOnly={simular.isPending} value={texto} onChange={(e) => setTexto(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <Boton type="submit" cargando={simular.isPending}>Enviar</Boton>
          <Boton type="button" variante="secundario" disabled={simular.isPending} onClick={() => {
            setSesion(crypto.randomUUID()); setMensajes([]); setTexto("");
          }}>Nueva conversación</Boton>
        </div>
      </form>
    </Tarjeta>
  );
}
