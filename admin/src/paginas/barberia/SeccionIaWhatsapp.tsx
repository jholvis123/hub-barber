import type { IaWhatsappAdmin, ModeloIaWhatsapp, ProveedorIaWhatsapp, SimulacionIaWhatsapp } from "@bar/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";
import { pedirAdmin } from "../../core/api/cliente";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { AreaTexto, Campo } from "../../ui/componentes/Campo";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

const proveedores = {
  reglas: { nombre: "Sin IA", modelo: null },
  gemini: { nombre: "Google Gemini", modelo: "gemini-3.5-flash-lite" },
  openai: { nombre: "OpenAI", modelo: "gpt-6-luna" },
  deepseek: { nombre: "DeepSeek", modelo: "deepseek-flash" },
} satisfies Record<ProveedorIaWhatsapp, { nombre: string; modelo: ModeloIaWhatsapp | null }>;

const estados = { "sin-clave": "Sin clave", "sin-verificar": "Guardada, pendiente de verificación", verificada: "Verificada" };
const errores: Record<string, string> = {
  credencial: "El proveedor rechazó la API Key o sus permisos.", "429": "El proveedor devolvió HTTP 429 (cuota o frecuencia).",
  "no-disponible": "No se pudo contactar al proveedor.", timeout: "El proveedor tardó demasiado en responder.",
  "respuesta-invalida": "El proveedor devolvió una respuesta que no se pudo usar.",
  "salida-truncada": "Gemini alcanzó el límite de tokens antes de entregar una respuesta utilizable.",
  "salida-filtrada": "Gemini filtró la entrada o su respuesta.",
  limite: "Se alcanzó un cupo de IA.", "pausa-proveedor": "El proveedor está en pausa tras un fallo.",
  contexto: "El contexto supera el límite por llamada.", "configuracion-cambio": "La configuración cambió antes de la llamada.",
  "modelo-no-disponible": "Gemini devolvió HTTP 404 para el modelo configurado. Revisa el acceso del proyecto.",
  "solicitud-rechazada": "Gemini rechazó los parámetros de la solicitud (HTTP 400).",
  "datos-reales-desactivados": "El servidor tiene desactivado el uso con clientes (WHATSAPP_IA_DATOS_REALES).",
  "cifrado-no-configurado": "El servidor no tiene configurado el cifrado BYOK.",
  "ia-inactiva": "La IA está desactivada en esta barbería.",
  "proveedor-reglas": "La barbería no tiene un proveedor de IA seleccionado.",
  "sin-clave": "No hay API Key guardada.",
  "sin-verificar": "La API Key todavía no está verificada.",
  "sin-aprobacion": "Falta aprobar el uso con clientes. Verificar la conexión no concede esa aprobación.",
  descifrado: "El servidor no puede descifrar la API Key guardada.",
  "cuota-dia": "La consulta excedía el cupo diario de la barbería.",
  "cuota-mes": "La consulta excedía el cupo mensual de la barbería.",
  "cuota-cliente": "El cliente alcanzó su cupo diario de IA.",
  "turno-no-vigente": "El turno del cliente ya no estaba vigente.",
  "sin-interpretacion": "El modelo no produjo una interpretación aplicable.",
  "error-interno": "El servidor no pudo completar la interpretación.",
  "numero-equipo": "El remitente pertenece al equipo; recibió el saludo interno.",
  "sin-telefono": "WhatsApp no proporcionó un teléfono utilizable para el flujo de reservas.",
  "numero-no-vinculado": "No hay un Phone Number ID activo que resuelva a esta barbería.",
  "atencion-humana": "La atención humana está activada para la barbería.",
  "chatbot-desactivado": "El chatbot de WhatsApp está desactivado para este número.",
  "comando-local": "Comando atendido por el servidor (por ejemplo, una confirmación).",
  "sin-texto": "El turno no tenía texto utilizable para interpretar.",
};
const limitesChat = [
  ["mensajesMinuto", "Mensajes por cliente por minuto", 1, 5],
  ["consultasClienteDia", "Consultas de IA por cliente al día", 1, 30],
  ["maxCaracteres", "Caracteres por mensaje", 100, 1000],
  ["salidaMaxima", "Tokens de salida por respuesta", 64, 300],
  ["memoriaMensajes", "Turnos recientes de contexto", 0, 10],
  ["memoriaHoras", "Caducidad del contexto por inactividad (horas)", 1, 72],
  ["pausaAbusoMinutos", "Minutos de pausa por abuso reiterado", 1, 15],
] as const;
const bloqueos: Record<string, string> = {
  "evento-atrasado": "Mensaje antiguo o fuera de orden", "turno-expirado": "Respuesta obsoleta descartada",
  frecuencia: "Frecuencia de mensajes", longitud: "Longitud del mensaje", concurrencia: "Turno en curso",
  pausa: "Chat en pausa por abuso", abuso: "Pausas iniciadas por abuso reiterado",
  "cuota-cliente": "Cupo individual de IA", "cuota-barberia": "Cupo de IA de la barbería", politica: "Política del asistente",
};
const etapas: Record<string, string> = {
  recepcion: "Recepción y validación", cola: "Espera dentro del lote", postgres: "PostgreSQL (tiempo acumulado)",
  motor: "Motor conversacional (incluye IA y consultas)", procesamiento: "Procesamiento local",
  proveedor: "Proveedor de IA", envio: "Envío a WhatsApp", total: "Turno completo",
};
const milisegundos = (ms: number) => ms < 0 ? "> 60.000" : Math.round(ms).toLocaleString("es-BO");

export function SeccionIaWhatsapp({ barberiaId }: { barberiaId: string }) {
  const ruta = `/barberias/${barberiaId}/whatsapp/ia`;
  const cache = useQueryClient();
  const clave = ["ia-whatsapp", barberiaId];
  const consulta = useQuery({ queryKey: clave, queryFn: () => pedirAdmin<IaWhatsappAdmin>(ruta) });

  return <Tarjeta titulo="Inteligencia artificial" descripcion="Usa una API Key de esta barbería y controla cuándo el asistente puede usarla.">
    {consulta.isPending ? <Cargando texto="Cargando inteligencia artificial…" /> :
      consulta.isError ? <ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} /> :
        <FormularioIa key={`${barberiaId}:${consulta.data.configuracion.version}`} datos={consulta.data}
          ruta={ruta} actualizar={() => cache.invalidateQueries({ queryKey: clave })} />}
  </Tarjeta>;
}

function FormularioIa({ datos, ruta, actualizar }: {
  datos: IaWhatsappAdmin; ruta: string; actualizar: () => Promise<void>;
}) {
  const { configuracion: cfg, consumo } = datos;
  const titulo = useId();
  const [proveedor, setProveedor] = useState(cfg.proveedor);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [simulacion, setSimulacion] = useState<SimulacionIaWhatsapp | null>(null);
  const [mostrarClave, setMostrarClave] = useState(false);
  const [eliminar, setEliminar] = useState(false);
  const [revision, setRevision] = useState(false);
  const [sesion, setSesion] = useState<string | null>(null);
  const [chat, setChat] = useState<SimulacionIaWhatsapp["turnos"]>([]);
  const [borrador, setBorrador] = useState("");
  const [ficticio, setFicticio] = useState(false);
  const modelo = proveedores[proveedor].modelo;

  async function enviar(sufijo: string, cuerpo: Record<string, unknown>, exito: string) {
    setOcupado(true);
    setMensaje("");
    try {
      const r = await pedirAdmin<{ ok: boolean; error?: string } | undefined>(`${ruta}${sufijo}`, {
        metodo: "POST", cuerpo: { ...cuerpo, version: cfg.version },
      });
      setMensaje(r && !r.ok ? errores[r.error ?? ""] ?? "No se pudo verificar la conexión." : exito);
      if (sufijo !== "/probar") avisar(exito);
      await actualizar();
    } catch (error) {
      avisarError(error);
      setMensaje("No se pudo completar la operación.");
    } finally { setOcupado(false); }
  }

  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const texto = (nombre: string) => String(form.get(nombre) ?? "");
    const clave = texto("clave").trim();
    const input = e.currentTarget.elements.namedItem("clave");
    if (input instanceof HTMLInputElement) input.value = "";
    void enviar("", {
      proveedor, modelo, activa: !!modelo && form.has("activa"), nombre: texto("nombre"),
      tono: texto("tono"), saludo: texto("saludo"), personalidad: texto("personalidad"),
      promptPersonalizado: texto("promptPersonalizado"),
      longitud: texto("longitud"), emojis: form.has("emojis"),
      solicitudesDia: Number(form.get("solicitudesDia")), solicitudesMes: Number(form.get("solicitudesMes")),
      tokensDia: Number(form.get("tokensDia")), tokensMes: Number(form.get("tokensMes")),
      ...Object.fromEntries(limitesChat.map(([campo]) => [campo, Number(form.get(campo))])),
      ...(clave && { clave }),
    }, "Configuración guardada.");
  }

  async function simular() {
    setOcupado(true);
    setSimulacion(null);
    setMensaje("Ejecutando la conversación ficticia con el proveedor…");
    try {
      setSimulacion(await pedirAdmin<SimulacionIaWhatsapp>(`${ruta}/simular`, {
        metodo: "POST", cuerpo: { version: cfg.version },
      }));
      setMensaje("Conversación ficticia terminada. Revisa qué turnos respondió el proveedor y cuáles usaron reglas.");
      await actualizar();
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No se pudo ejecutar la conversación ficticia.");
    } finally {
      setOcupado(false);
    }
  }

  async function enviarTurno(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const texto = borrador.trim();
    if (ocupado || !texto || !ficticio) return;
    const id = sesion ?? crypto.randomUUID();
    setSesion(id);
    setOcupado(true);
    setMensaje("Procesando el mensaje ficticio…");
    try {
      const turno = await pedirAdmin<Omit<SimulacionIaWhatsapp["turnos"][number], "mensaje">>(`${ruta}/simular/turno`, {
        metodo: "POST", cuerpo: { version: cfg.version, sesion: id, mensaje: texto, ficticio },
      });
      setChat((anterior) => [...anterior, { ...turno, mensaje: texto }]);
      setBorrador("");
      setMensaje("Respuesta ficticia recibida.");
      await actualizar();
    } catch (error) {
      setMensaje(error instanceof Error ? error.message : "No se pudo enviar el mensaje ficticio.");
    } finally {
      setOcupado(false);
    }
  }

  return <div className="grid gap-4">
    <div className="grid gap-1 text-sm">
      <p><strong>Credencial:</strong> {estados[cfg.credencial]}. <strong>Uso con clientes:</strong> {cfg.datosReales ? "aprobado" : "pendiente de aprobación"}.</p>
      <p><strong>Estado en WhatsApp:</strong> {datos.impedimentoWhatsapp || cfg.impedimento
        ? "La IA no está disponible para este flujo."
        : cfg.impedimento === null ? "La IA puede interpretar desde el primer mensaje, si el turno pasa los controles."
          : "El servidor todavía no informa el estado de WhatsApp."}</p>
      {datos.impedimentoWhatsapp && <p>{errores[datos.impedimentoWhatsapp]}</p>}
      {cfg.impedimento && <p>{errores[cfg.impedimento] ?? "La configuración actual impide usar IA."}</p>}
      {cfg.pausaHasta && <p>Fin de la pausa (UTC): <time dateTime={cfg.pausaHasta}>{cfg.pausaHasta.replace("T", " ").slice(0, 19)}</time>.</p>}
    </div>
    <form method="post" action={`/api/admin${ruta}`} aria-labelledby={titulo} onSubmit={guardar} className="grid gap-4">
      <h3 id={titulo} className="text-sm font-semibold">Configuración del asistente</h3>
      <fieldset className="grid gap-2" disabled={ocupado}>
        <legend className="text-sm font-semibold">Proveedor</legend>
        <div className="flex flex-wrap gap-3">
          {(Object.keys(proveedores) as ProveedorIaWhatsapp[]).map((id) => <label key={id} className="text-sm">
            <input type="radio" name="proveedor" value={id} checked={proveedor === id} onChange={() => setProveedor(id)} />{" "}
            {proveedores[id].nombre}{id === "gemini" && " · recomendado para pruebas"}
          </label>)}
        </div>
        {modelo && <>
          <label className="text-sm">Modelo <select name="modelo" className="rounded-md border border-linea bg-papel p-2"><option>{modelo}</option></select></label>
          <label className="text-sm"><input type="checkbox" name="activa" defaultChecked={cfg.activa} /> Activar IA</label>
          <Campo etiqueta="API Key nueva (deja vacío para conservar la actual)" name="clave" type={mostrarClave ? "text" : "password"}
            autoComplete="new-password" autoCapitalize="none" spellCheck={false} minLength={16} maxLength={512} disabled={!cfg.disponible} />
          <Boton type="button" variante="secundario" aria-pressed={mostrarClave} onClick={() => setMostrarClave(!mostrarClave)}>Mostrar API Key</Boton>
          <p className="text-xs text-tinta-suave">Cambiar el proveedor o reemplazar la clave requiere otra verificación y aprobación.</p>
        </>}
      </fieldset>
      <fieldset className="grid gap-2" disabled={ocupado}>
        <legend className="text-sm font-semibold">Estilo de conversación</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo etiqueta="Nombre del asistente" name="nombre" maxLength={40} defaultValue={cfg.nombre} />
          <label className="grid gap-1 text-sm">Tono
            <select name="tono" defaultValue={cfg.tono} className="rounded-md border border-linea bg-papel p-2">
              <option value="cercano">Cercano</option><option value="formal">Formal</option><option value="casual">Casual</option>
            </select>
          </label>
          <Campo etiqueta="Saludo cuando responde la IA" name="saludo" maxLength={160} defaultValue={cfg.saludo} />
          <label className="grid gap-1 text-sm">Longitud
            <select name="longitud" defaultValue={cfg.longitud} className="rounded-md border border-linea bg-papel p-2">
              <option value="breve">Breve</option><option value="normal">Normal</option>
            </select>
          </label>
        </div>
        <AreaTexto etiqueta="Personalidad (sin datos de clientes ni credenciales)" name="personalidad" maxLength={400} defaultValue={cfg.personalidad} />
        <AreaTexto etiqueta="Prompt personalizado" name="promptPersonalizado" maxLength={500} defaultValue={cfg.promptPersonalizado}
          ayuda="Orienta la cortesía del asistente. Las reglas, acciones permitidas y confirmaciones de reservas las aplica el servidor." />
        <label className="text-sm"><input type="checkbox" name="emojis" defaultChecked={cfg.emojis} /> Permitir emojis</label>
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-2" disabled={ocupado}>
        <legend className="text-sm font-semibold">Límites de consumo (UTC; 0 bloquea el consumo)</legend>
        <Campo etiqueta="Solicitudes por día" name="solicitudesDia" type="number" min={0} max={1000} defaultValue={cfg.solicitudesDia} required />
        <Campo etiqueta="Solicitudes por mes" name="solicitudesMes" type="number" min={0} max={20000} defaultValue={cfg.solicitudesMes} required />
        <Campo etiqueta="Tokens por día" name="tokensDia" type="number" min={0} max={2000000} defaultValue={cfg.tokensDia} required />
        <Campo etiqueta="Tokens por mes" name="tokensMes" type="number" min={0} max={30000000} defaultValue={cfg.tokensMes} required />
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-2" disabled={ocupado}>
        <legend className="text-sm font-semibold">Protección por cliente</legend>
        <p className="text-sm text-tinta-suave sm:col-span-2">Se procesa un solo turno simultáneo por cliente. Los valores del formulario pueden reducir los límites máximos.</p>
        {limitesChat.map(([campo, etiqueta, min, max]) => <Campo key={campo} etiqueta={etiqueta} name={campo} type="number"
          min={min} max={max} step={1} defaultValue={cfg[campo] ?? (campo === "memoriaHoras" ? 24 : max)} required />)}
      </fieldset>
      <Boton type="submit" cargando={ocupado}>Guardar ajustes de IA</Boton>
    </form>
    {cfg.credencial !== "sin-clave" && <div className="flex flex-wrap gap-2">
      <Boton type="button" variante="secundario" disabled={ocupado || !cfg.disponible} onClick={() => void enviar("/probar", {}, "Conexión verificada con datos ficticios.")}>Probar conexión</Boton>
      <Boton type="button" variante="secundario" disabled={ocupado} onClick={() => setEliminar(!eliminar)}>Eliminar API Key</Boton>
      {eliminar && <Boton type="button" disabled={ocupado} onClick={() => void enviar("/eliminar", {}, "API Key eliminada.")}>Confirmar eliminación</Boton>}
    </div>}
    {(cfg.datosReales || (cfg.datosRealesDisponibles && cfg.credencial === "verificada")) && <div className="grid gap-2">
      {!cfg.datosReales && <label className="text-sm"><input type="checkbox" checked={revision} onChange={(e) => setRevision(e.currentTarget.checked)} /> Revisé y aprobé el tratamiento de datos para esta cuenta y credencial. Para Gemini, verifiqué que el proyecto tiene facturación activa.</label>}
      <Boton type="button" variante="secundario" disabled={ocupado || (!cfg.datosReales && !revision)}
        onClick={() => void enviar("/aprobar", { aprobar: !cfg.datosReales }, "Aprobación actualizada.")}>
        {cfg.datosReales ? "Retirar aprobación" : "Aprobar uso con clientes"}
      </Boton>
    </div>}
    <p role="status" className="text-sm">{mensaje}</p>
    <section className="grid gap-2" aria-label="Conversación ficticia BYOK">
      <h3 className="font-semibold">Conversación ficticia BYOK</h3>
      <p className="text-sm text-tinta-suave">Prueba precios, memoria y una reserva ficticia con la API Key guardada. Usa un guion fijo, no envía WhatsApp y consume el cupo de la barbería. Espera un minuto después de probar la conexión.</p>
      <Boton type="button" variante="secundario" className="justify-self-start" disabled={ocupado || !cfg.disponible || cfg.credencial !== "verificada"}
        onClick={() => void simular()}>Simular conversación ficticia</Boton>
      <form action={`/api/admin${ruta}/simular/turno`} method="post" onSubmit={enviarTurno} aria-label="Chat ficticio interactivo" className="grid gap-2">
        <label className="text-sm"><input type="checkbox" name="ficticio" required checked={ficticio}
          onChange={(e) => setFicticio(e.currentTarget.checked)} /> Usaré solo datos inventados, sin datos de clientes ni credenciales.</label>
        <Campo etiqueta="Mensaje ficticio" name="mensaje" value={borrador} onChange={(e) => setBorrador(e.currentTarget.value)}
          maxLength={cfg.maxCaracteres} required enterKeyHint="send" disabled={ocupado || !cfg.disponible || cfg.credencial !== "verificada"} />
        <div className="flex flex-wrap gap-2">
          <Boton type="submit" disabled={ocupado || !cfg.disponible || cfg.credencial !== "verificada" || chat.length >= 16}>Enviar mensaje ficticio</Boton>
          {sesion && <Boton type="button" variante="secundario" disabled={ocupado} onClick={() => {
            setSesion(null);
            setChat([]);
            setBorrador("");
            setMensaje("Conversación ficticia reiniciada.");
          }}>Nueva conversación</Boton>}
        </div>
      </form>
      {[{ titulo: "Chat interactivo", turnos: chat }, { titulo: "Guion de ejemplo", turnos: simulacion?.turnos ?? [] }].map(({ titulo, turnos }) =>
        turnos.length > 0 && <ol key={titulo} aria-label={titulo} className="grid gap-2">
        {turnos.map((turno, indice) => <li key={indice} className="grid min-w-0 gap-1 rounded-lg border border-linea p-3 text-sm">
          <p><strong>Cliente ficticio:</strong> {turno.mensaje}</p>
          <p className="whitespace-pre-wrap break-words">{turno.respuesta}</p>
          <p className="text-xs text-tinta-suave">
            {turno.motor === "reglas" ? "Reglas" : proveedores[turno.motor].nombre}
            {turno.fallback && ` · ${turno.fallback === "limite" ? "Cupo agotado" : "Proveedor sin respuesta utilizable"}`}
            {` · Cita: ${turno.cita?.toLowerCase() ?? "sin registrar"}`}
            {turno.ms !== undefined && ` · ${turno.ms} ms`}
          </p>
        </li>)}
      </ol>)}
    </section>
    <section id="consumo-diagnostico" className="grid scroll-mt-4 gap-3 sm:grid-cols-2" aria-label="Consumo y diagnóstico">
      <h3 className="font-semibold sm:col-span-2">Consumo y diagnóstico</h3>
      <div className="grid min-w-0 gap-2 rounded-lg border border-linea p-3 text-sm sm:col-span-2">
        <h4 className="font-semibold">Rendimiento · mes en curso (UTC)</h4>
        <p>Configurado: {proveedores[cfg.proveedor].nombre}{cfg.modelo ? ` · ${cfg.modelo}` : ""}.</p>
        {consumo.rendimiento?.respuestas.length ? <dl className="grid gap-1">
          {consumo.rendimiento.respuestas.map(({ motor, modelo, total }) => <div key={`${motor}:${modelo}`} className="flex justify-between gap-3">
            <dt>{motor === "reglas" ? "Respuestas por reglas" :
              `Respuestas con ${proveedores[motor as ProveedorIaWhatsapp]?.nombre ?? motor}${modelo ? ` · ${modelo}` : ""}`}</dt><dd>{total}</dd>
          </div>)}
        </dl> : <p>Todavía no se registraron respuestas.</p>}
        {!!consumo.rendimiento?.latencia.length && <div className="overflow-x-auto">
          <table className="w-full text-left">
            <caption className="text-left">Latencia en milisegundos; percentiles aproximados por rangos.</caption>
            <thead><tr>{["Etapa", "Muestras", "Promedio", "p50", "p95", "p99"].map((columna) => <th key={columna} scope="col" className="p-1">{columna}</th>)}</tr></thead>
            <tbody>{consumo.rendimiento.latencia.map((fila) => <tr key={fila.etapa}>
              <th scope="row" className="p-1 font-medium">{etapas[fila.etapa] ?? fila.etapa}</th>
              {[fila.muestras.toLocaleString("es-BO"), ...[fila.promedio, fila.p50, fila.p95, fila.p99].map(milisegundos)].map((valor, i) =>
                <td key={i} className="p-1 tabular-nums">{valor}</td>)}
            </tr>)}</tbody>
          </table>
        </div>}
      </div>
      {(["dia", "mes"] as const).map((periodo) => {
        const c = consumo[periodo];
        return <div key={periodo} className="rounded-lg border border-linea p-3 text-sm">
          <h3 className="font-semibold">{periodo === "dia" ? "Hoy (UTC)" : "Mes en curso (UTC)"}</h3>
          <p>{c.solicitudes} solicitudes · {c.entrada + c.salida} tokens medidos · {c.reservados} comprometidos o sin medición · {c.fallos} errores</p>
          {c.ultimoError && <p>{errores[c.ultimoError] ?? "Error del proveedor"}</p>}
        </div>;
      })}
      <div className="rounded-lg border border-linea p-3 text-sm sm:col-span-2">
        <h4 className="font-semibold">Motivos de atención sin IA · mes en curso (UTC)</h4>
        {consumo.motivosReglas?.length ? <dl className="mt-2 grid gap-1">
          {consumo.motivosReglas.map(({ motivo, total }) => <div key={motivo} className="flex items-baseline justify-between gap-3">
            <dt>{errores[motivo] ?? "Otro motivo"}</dt><dd>{total}</dd>
          </div>)}
        </dl> : <p>Sin motivos registrados.</p>}
      </div>
      <div className="rounded-lg border border-linea p-3 text-sm sm:col-span-2">
        <h4 className="font-semibold">Bloqueos e incidentes · mes en curso (UTC)</h4>
        {consumo.seguridad?.length ? <dl className="mt-2 grid gap-1">
          {consumo.seguridad.map(({ motivo, total }) => <div key={motivo} className="flex items-baseline justify-between gap-3">
            <dt>{bloqueos[motivo] ?? "Otro bloqueo"}</dt><dd>{total}</dd>
          </div>)}
        </dl> : <p>Sin bloqueos registrados.</p>}
      </div>
    </section>
  </div>;
}
