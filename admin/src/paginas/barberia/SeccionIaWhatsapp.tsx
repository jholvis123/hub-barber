import type { IaWhatsappAdmin, ProveedorCatalogoIa, ProveedorIaWhatsapp, ResultadoComparacionIa, SimulacionIaWhatsapp } from "@bar/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type FormEvent } from "react";
import { ErrorApiPanel, pedirAdmin } from "../../core/api/cliente";
import { avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { AreaTexto, Campo } from "../../ui/componentes/Campo";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Tarjeta } from "../../ui/componentes/Tarjeta";
import { VistaMensajeWhatsapp } from "./VistaMensajeWhatsapp";

const proveedores = {
  reglas: { nombre: "Reglas de BarberHub", descripcion: "Atención sin proveedor de IA para texto." },
  gemini: { nombre: "Google Gemini", descripcion: "Modelos Flash para conversación de alto volumen." },
  openai: { nombre: "OpenAI", descripcion: "Responses API con resultados estructurados." },
  deepseek: { nombre: "DeepSeek", descripcion: "Chat en modo JSON con razonamiento desactivado." },
  anthropic: { nombre: "Anthropic Claude", descripcion: "Messages API con Haiku y Sonnet." },
  groq: { nombre: "Groq Cloud", descripcion: "Inferencia de baja latencia; consulta el cupo del plan." },
  cloudflare: { nombre: "Workers AI", descripcion: "Inferencia por cuenta de Cloudflare." },
  openrouter: { nombre: "OpenRouter", descripcion: "Enrutamiento a un operador autorizado por modelo." },
  ollama: { nombre: "Ollama", descripcion: "Modelos instalados en un servidor privado autorizado." },
} satisfies Record<ProveedorIaWhatsapp, { nombre: string; descripcion: string }>;

const secciones = [
  ["proveedores", "Proveedores y credenciales"], ["personalidad", "Personalidad"],
  ["voz", "Voz"],
  ["memoria", "Memoria"], ["consumo", "Consumo y seguridad"], ["simulador", "Simulador"], ["diagnostico", "Rendimiento y diagnóstico"],
] as const;
type Seccion = typeof secciones[number][0];

const estados = { "sin-clave": "Sin clave guardada", "sin-verificar": "Clave guardada · Pendiente de verificación", verificada: "Clave guardada · Verificada" };
const errores: Record<string, string> = {
  credencial: "El proveedor rechazó la API Key o sus permisos.", "429": "El proveedor devolvió HTTP 429 (cuota o frecuencia).",
  "no-disponible": "No se pudo contactar al proveedor.", timeout: "El proveedor tardó demasiado en responder.",
  "respuesta-invalida": "El proveedor devolvió una respuesta que no se pudo usar.",
  "salida-truncada": "El proveedor alcanzó el límite de salida antes de terminar el JSON.",
  "salida-filtrada": "El proveedor filtró la entrada o su respuesta.",
  "saldo-insuficiente": "Saldo insuficiente o facturación desactivada.",
  "cuota-agotada": "El proveedor informó que se agotó la cuota de la cuenta.",
  "prueba-no-admitida": "No se admitió la prueba. Revisa la credencial, el cupo o la espera de un minuto.",
  revocada: "Conexión revocada en BarberHub.",
  limite: "Se alcanzó un cupo de IA.", "pausa-proveedor": "El proveedor está en pausa tras un fallo.",
  contexto: "El contexto supera el límite por llamada.", "configuracion-cambio": "La configuración cambió antes de la llamada.",
  "modelo-no-disponible": "El modelo no está disponible para esa cuenta o instalación.",
  "solicitud-rechazada": "El proveedor rechazó los parámetros de la solicitud.",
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
  "voz-descarga": "Descarga de audio de Meta", "voz-decodificacion": "Validación y decodificación del audio",
};
const milisegundos = (ms: number) => ms < 0 ? "> 60.000" : Math.round(ms).toLocaleString("es-BO");
const origenes = { whatsapp: "WhatsApp real", verificacion: "Prueba de conexión", simulacion: "Simulación", historico: "Histórico sin origen", voz: "Transcripción de voz" };

export function SeccionIaWhatsapp({ barberiaId }: { barberiaId: string }) {
  const [seccion, setSeccion] = useState<Seccion>("proveedores");
  const [vista, setVista] = useState<{ barberiaId: string; proveedor: ProveedorIaWhatsapp }>();
  const [mensaje, setMensaje] = useState("");
  const ruta = `/barberias/${barberiaId}/whatsapp/ia`;
  const cache = useQueryClient();
  const clave = ["ia-whatsapp", barberiaId];
  const consulta = useQuery({ queryKey: clave, queryFn: () => pedirAdmin<IaWhatsappAdmin>(ruta) });
  const configuracion = consulta.data?.configuracion;
  const guardadas = configuracion?.proveedores?.filter((p) => p.credencial !== "sin-clave") ?? [];
  const proveedorInicial = configuracion?.proveedor === "reglas"
    ? (guardadas.find((p) => p.credencial === "verificada") ?? guardadas[0])?.proveedor ?? "reglas"
    : configuracion?.proveedor ?? "reglas";
  const administrar = (proveedor: ProveedorIaWhatsapp) => setVista({ barberiaId, proveedor });

  return <Tarjeta titulo="Inteligencia artificial" descripcion="Usa una API Key de esta barbería y controla cuándo el asistente puede usarla.">
    {consulta.isPending ? <Cargando texto="Cargando inteligencia artificial…" /> :
      !consulta.data ? <ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} /> :
        <FormularioIa key={`${barberiaId}:${consulta.data.configuracion.version}`} datos={consulta.data} seccion={seccion} seleccionarSeccion={setSeccion}
           proveedor={vista?.barberiaId === barberiaId ? vista.proveedor : proveedorInicial}
           setProveedor={administrar} setMensaje={setMensaje}
          ruta={ruta} actualizar={async (nueva) => {
            if (nueva) {
              await cache.cancelQueries({ queryKey: clave });
              cache.setQueryData<IaWhatsappAdmin>(clave, (anterior) =>
                anterior && nueva.version >= anterior.configuracion.version ? { ...anterior, configuracion: nueva } : anterior);
            }
            await cache.invalidateQueries({ queryKey: clave });
          }} />}
    {consulta.isRefetchError && <p className="text-sm">No se pudo actualizar la vista. Se muestra la última configuración confirmada.</p>}
    <p role="status" className="text-sm">{mensaje}</p>
  </Tarjeta>;
}

function FormularioIa({ datos, ruta, actualizar, seccion, seleccionarSeccion, proveedor, setProveedor, setMensaje }: {
  datos: IaWhatsappAdmin; ruta: string; actualizar: (nueva?: IaWhatsappAdmin["configuracion"]) => Promise<void>;
  seccion: Seccion; seleccionarSeccion: (seccion: Seccion) => void;
  proveedor: ProveedorIaWhatsapp; setProveedor: (proveedor: ProveedorIaWhatsapp) => void;
  setMensaje: (mensaje: string) => void;
}) {
  const { configuracion: cfg, consumo } = datos;
  const titulo = useId();
  const tituloVoz = useId();
  const tituloConexion = useId();
  const [ocupado, setOcupado] = useState(false);
  const [simulacion, setSimulacion] = useState<SimulacionIaWhatsapp | null>(null);
  const [eliminar, setEliminar] = useState(false);
  const [revision, setRevision] = useState(false);
  const [sesion, setSesion] = useState<string | null>(null);
  const [chat, setChat] = useState<SimulacionIaWhatsapp["turnos"]>([]);
  const [borrador, setBorrador] = useState("");
  const [ficticio, setFicticio] = useState(false);
  const catalogo = cfg.proveedores ?? [];
  const seleccionado = catalogo.find((p) => p.proveedor === proveedor);
  const groq = catalogo.find((p) => p.proveedor === "groq");
  const modelo = seleccionado?.modelo ?? null;
  const conexionesGuardadas = catalogo.filter((p) => p.credencial !== "sin-clave");
  const estadoVoz = !groq || groq.credencial === "sin-clave" ? "Falta guardar la clave"
    : !cfg.vozAutorizada ? (groq.credencial === "verificada" ? "Falta autorizar el uso de voz" : "Falta verificar la conexión")
      : !datos.vozHabilitada ? "Transcripción apagada en el chatbot"
        : datos.impedimentoWhatsapp || !cfg.datosRealesDisponibles || !groq.disponible ? "No disponible" : "Habilitada";
  const ultima = consumo.rendimiento?.ultimaRespuesta;
  const [ollamaInstalados, setOllamaInstalados] = useState<string[] | null>(null);

  async function enviar(sufijo: string, cuerpo: Record<string, unknown>, exito: string) {
    setOcupado(true);
    setMensaje("");
    try {
      const r = await pedirAdmin<{ ok?: boolean; error?: string; configuracion?: IaWhatsappAdmin["configuracion"] } | undefined>(`${ruta}${sufijo}`, {
        metodo: "POST", cuerpo: { ...cuerpo, version: cfg.version },
      });
      const nueva = r?.configuracion;
      const guardada = nueva?.proveedores?.find((p) => p.proveedor === proveedor);
      const detalle = r?.ok === false ? errores[r.error ?? ""] ?? "No se pudo verificar la conexión."
        : sufijo === "/credencial" && guardada
          ? `${proveedores[proveedor].nombre} · ${guardada.modelo}: ${estados[guardada.credencial]}.`
        : sufijo === "/seleccion" && nueva?.proveedor !== "reglas" && nueva?.impedimento
          ? `${exito} ${errores[nueva.impedimento] ?? "Queda un requisito pendiente para usar IA con clientes."}` : exito;
      setMensaje(detalle);
      await actualizar(nueva);
      return true;
    } catch (error) {
      avisarError(error);
      setMensaje(error instanceof Error ? error.message : "No se pudo completar la operación.");
      if (error instanceof ErrorApiPanel && error.estado === 409) await actualizar();
      return false;
    } finally { setOcupado(false); }
  }

  function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (seccion === "personalidad") {
      void enviar("/ajustes", { ...Object.fromEntries(form), emojis: form.has("emojis") }, "Personalidad guardada.");
    } else {
      void enviar("/ajustes", Object.fromEntries([...form].map(([campo, valor]) => [campo, Number(valor)])),
        seccion === "memoria" ? "Memoria guardada." : "Límites guardados.");
    }
  }

  function seleccionarActivo() {
    void enviar("/seleccion", { proveedor, modelo }, `${proveedores[proveedor].nombre} quedó seleccionado para WhatsApp.`);
  }

  async function guardarCredencial(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!seleccionado) return;
    const form = new FormData(e.currentTarget);
    const clave = String(form.get("clave") ?? "").trim();
    const cuentaId = String(form.get("cuentaId") ?? "").trim();
    const campoClave = e.currentTarget.elements.namedItem("clave");
    const guardada = await enviar("/credencial", { proveedor, modelo: form.get("modelo"), ...(clave && { clave }), ...(cuentaId && { cuentaId }) },
      `Conexión de ${proveedores[proveedor].nombre} guardada.`);
    if (guardada && campoClave instanceof HTMLInputElement) campoClave.value = "";
  }

  async function consultarOllama() {
    setOcupado(true);
    try {
      const r = await pedirAdmin<{ modelos: string[]; error?: string }>(`${ruta}/ollama/modelos`, {
        metodo: "POST", cuerpo: { version: cfg.version },
      });
      setOllamaInstalados(r.error ? null : r.modelos);
      setMensaje(r.error ? errores[r.error] ?? r.error : r.modelos.length
        ? "Modelos instalados identificados. Espera un minuto antes de probar la conexión."
        : "No se encontraron modelos instalados compatibles.");
    } catch (error) { avisarError(error); }
    finally { setOcupado(false); }
  }

  async function simular() {
    setOcupado(true);
    setSimulacion(null);
    setMensaje("Ejecutando la conversación ficticia con el proveedor…");
    try {
      setSimulacion(await pedirAdmin<SimulacionIaWhatsapp>(`${ruta}/simular`, {
        metodo: "POST", cuerpo: { version: cfg.version, ficticio: true },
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

  return <div className="grid min-w-0 gap-5">
    <nav aria-label="Configuración de inteligencia artificial" className="flex flex-wrap gap-2 border-b border-linea pb-3">
      {secciones.map(([id, etiqueta]) => <button key={id} type="button" aria-current={seccion === id ? "page" : undefined}
        className={`rounded-md border px-3 py-2 text-sm font-medium ${seccion === id ? "border-current bg-papel" : "border-transparent text-tinta-suave"}`}
        onClick={() => seleccionarSeccion(id)}>{etiqueta}</button>)}
    </nav>
    <div className="grid gap-1 rounded-lg border border-linea p-3 text-sm">
      <p><strong>Texto en WhatsApp:</strong> {proveedores[cfg.proveedor].nombre}{cfg.modelo && ` · ${cfg.modelo}`}
        {cfg.proveedor !== "reglas" && ` · ${datos.impedimentoWhatsapp || cfg.impedimento !== null ? "No activo" : "Activo"}`}</p>
      <p><strong>Conexiones guardadas:</strong> {conexionesGuardadas.map((p) => `${proveedores[p.proveedor].nombre} · ${p.modelo}`).join("; ") || "Ninguna"}</p>
      <p><strong>Voz en WhatsApp:</strong> Groq Cloud · {cfg.modeloVoz ?? "whisper-large-v3-turbo"} · {estadoVoz}</p>
      <p><strong>Última respuesta por WhatsApp:</strong> {ultima ? <>
        {proveedores[ultima.motor as ProveedorIaWhatsapp]?.nombre ?? ultima.motor}{ultima.modelo && ` · ${ultima.modelo}`} ·{" "}
        <time dateTime={ultima.en}>{new Date(ultima.en).toLocaleString("es-BO", { timeZone: "America/La_Paz" })}</time>
      </> : "Sin respuesta registrada todavía."}</p>
      {datos.impedimentoWhatsapp && <p>{errores[datos.impedimentoWhatsapp]}</p>}
      {cfg.proveedor !== "reglas" && cfg.impedimento && <p>{errores[cfg.impedimento] ?? "La configuración actual impide usar IA para texto."}</p>}
      {cfg.pausaHasta && <p>Fin de la pausa (UTC): <time dateTime={cfg.pausaHasta}>{cfg.pausaHasta.replace("T", " ").slice(0, 19)}</time>.</p>}
    </div>
    {seccion === "proveedores" && <section className="grid gap-4" aria-label="Proveedores y credenciales">
      <fieldset disabled={ocupado}>
        <legend className="mb-3 font-semibold">Selecciona una conexión para administrarla</legend>
        <p className="mb-3 text-sm text-tinta-suave">Elegir una tarjeta, verificar la conexión o simular no cambia WhatsApp. Usa «Seleccionar para WhatsApp» para guardar ese cambio.</p>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {(["reglas", ...catalogo.map((p) => p.proveedor)] as ProveedorIaWhatsapp[]).map((id) => {
            const ficha = catalogo.find((p) => p.proveedor === id);
            const marca = proveedores[id];
            return <label key={id} className={`grid min-w-0 cursor-pointer gap-2 rounded-lg border p-3 text-sm ${proveedor === id ? "border-current bg-papel" : "border-linea"}`}>
              <span className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-semibold">
                  {id === "reglas" ? <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-md border border-linea text-base">≡</span>
                    : <span className="grid size-9 shrink-0 place-items-center rounded-md bg-white p-1.5"><img src={`/ia-proveedores/${id}.svg`} alt="" width="22" height="22" /></span>}
                  {marca.nombre}
                </span>
                <input type="radio" name="proveedor" value={id} checked={proveedor === id} onChange={() => {
                  setProveedor(id); setEliminar(false); setRevision(false); setMensaje("");
                }} />
              </span>
              <span className="text-tinta-suave">{marca.descripcion}</span>
              <span className="break-words text-xs">{ficha?.modelo ?? "Incluido"}</span>
              <span className="font-medium">{id === cfg.proveedor ? "Seleccionado para texto · " : ""}
                {ficha ? estados[ficha.credencial] : "Sin credenciales"}</span>
              {ficha?.datosReales && <span>Uso con clientes aprobado</span>}
              {ficha && !ficha.disponible && <span>No disponible en el servidor</span>}
              {ficha?.ultimoError && <span>{errores[ficha.ultimoError] ?? "La última comprobación no fue exitosa."}</span>}
            </label>;
          })}
        </div>
      </fieldset>
      {proveedor === cfg.proveedor && seleccionado && cfg.modelo !== modelo && <p className="text-sm">
        El modelo de esta conexión cambió. Verifícalo y selecciónalo para WhatsApp. Mientras no coincidan, el asistente usa reglas.
      </p>}
      {seleccionado && <form key={proveedor} method="post" action={`/api/admin${ruta}/credencial`} onSubmit={(e) => void guardarCredencial(e)}
        aria-labelledby={tituloConexion} className="grid gap-3 rounded-lg border border-linea p-4">
        <h3 id={tituloConexion} className="font-semibold">Conexión · {proveedores[proveedor].nombre}</h3>
        <fieldset className="grid gap-3 sm:grid-cols-2" disabled={ocupado || !seleccionado.disponible}>
          <label className="grid gap-1 text-sm">Modelo
            <select name="modelo" defaultValue={modelo ?? undefined} className="min-w-0 rounded-md border border-linea bg-papel p-2">
              {seleccionado.modelos.map((m) => <option key={m.id} value={m.id}
                disabled={proveedor === "ollama" && !!ollamaInstalados && !ollamaInstalados.includes(m.id) && m.id !== modelo}>
                {m.id}{proveedor === "ollama" && ollamaInstalados?.includes(m.id) ? " · Instalado" : ""}
              </option>)}
            </select>
          </label>
          <Campo etiqueta={proveedor === "cloudflare" || proveedor === "ollama" ? "Token nuevo" : "API Key nueva"}
            name="clave" type="password" autoComplete="new-password" autoCapitalize="none" spellCheck={false} minLength={16} maxLength={512}
            required={seleccionado.credencial === "sin-clave"} ayuda={seleccionado.credencial === "sin-clave"
              ? "Ingresa una clave para guardar la conexión." : "La clave guardada no se muestra. Deja el campo vacío para conservarla."} />
          {proveedor === "cloudflare" && <Campo etiqueta="Account ID de Cloudflare" name="cuentaId" pattern="[a-fA-F0-9]{32}" maxLength={32}
            ayuda="Solo es necesario al configurar o cambiar de cuenta." />}
          <Boton type="submit" className="justify-self-start">Guardar conexión</Boton>
        </fieldset>
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">Capacidades y tarifas documentadas</summary>
          <ul className="mt-2 grid gap-2">
            {seleccionado.modelos.map((m) => <li key={m.id} className="break-words">
              <strong>{m.id}</strong> · {m.plan} · {m.esquema === "solo-json" ? "JSON" : `JSON Schema ${m.esquema}`}
              {m.herramientas && " · Admite herramientas (deshabilitadas en BarberHub)"}
              {m.contexto && ` · ${m.contexto.toLocaleString("es-BO")} tokens de contexto`}
              {m.salida && ` · Hasta ${m.salida.toLocaleString("es-BO")} tokens de salida`}
              {m.tarifa && ` · USD ${m.tarifa[0]} entrada / ${m.tarifa[1]} salida por millón (tarifa publicada)`}
              {m.operador && ` · Operador: ${m.operador}`}{m.nota && ` · ${m.nota}`}
            </li>)}
          </ul>
          <a className="mt-2 inline-block underline" href={seleccionado.fuente} target="_blank" rel="noreferrer">Documentación oficial</a>
          {seleccionado.limites && <p className="mt-2">{seleccionado.limites.texto}{" "}
            <a className="underline" href={seleccionado.limites.fuente} target="_blank" rel="noreferrer">Consultar límites</a>
          </p>}
        </details>
      </form>}
      <div className="flex flex-wrap gap-2">
        <Boton type="button" disabled={ocupado || (proveedor === "reglas" ? cfg.proveedor === "reglas" : !seleccionado?.disponible || seleccionado.credencial !== "verificada" || cfg.proveedor === proveedor && cfg.modelo === modelo && cfg.activa)}
          onClick={seleccionarActivo}>{proveedor === "reglas" ? "Usar atención por reglas" : "Seleccionar para WhatsApp"}</Boton>
        {seleccionado && seleccionado.credencial !== "sin-clave" && <>
          {proveedor === "ollama" && <Boton type="button" variante="secundario" disabled={ocupado || !seleccionado.disponible}
            onClick={() => void consultarOllama()}>Consultar modelos instalados</Boton>}
          <Boton type="button" variante="secundario" disabled={ocupado || !seleccionado.disponible}
            onClick={() => void enviar("/probar", { proveedor }, "Conexión verificada con datos ficticios.")}>Probar conexión</Boton>
          {seleccionado.credencial === "verificada" && <Boton type="button" variante="secundario" disabled={ocupado}
            onClick={() => void enviar("/revocar", { proveedor }, "Conexión revocada en BarberHub.")}>Revocar conexión</Boton>}
          <Boton type="button" variante="secundario" disabled={ocupado} onClick={() => setEliminar(!eliminar)}>Eliminar credencial</Boton>
          {eliminar && <Boton type="button" disabled={ocupado} onClick={() => void enviar("/eliminar", { proveedor }, "Credencial eliminada.")}>Confirmar eliminación</Boton>}
        </>}
      </div>
      {seleccionado?.disponible && seleccionado.credencial === "sin-verificar" && <p className="text-sm text-tinta-suave">
        Pulsa «Probar conexión». Cuando esté verificada, podrás aprobar su uso con clientes y seleccionarla para texto{proveedor === "groq" && ", o autorizar la transcripción en Voz"}.
      </p>}
      {seleccionado && (seleccionado.datosReales || cfg.datosRealesDisponibles && seleccionado.credencial === "verificada") && <div className="grid gap-2">
        {proveedor === "openrouter" && <p className="text-sm">Antes de aprobar, configura la cuenta o su guardrail en modo ZDR only, sin Safety Retention.</p>}
        {!seleccionado.datosReales && <label className="text-sm"><input type="checkbox" checked={revision} onChange={(e) => setRevision(e.currentTarget.checked)} /> Revisé la privacidad, retención, región y facturación de este proveedor, cuenta y modelo para tratar datos de clientes.</label>}
        <Boton type="button" className="justify-self-start" variante="secundario" disabled={ocupado || (!seleccionado.datosReales && !revision)}
          onClick={() => void enviar("/aprobar", { aprobar: !seleccionado.datosReales, proveedor }, "Aprobación actualizada.")}>
          {seleccionado.datosReales ? "Revocar uso con clientes" : "Aprobar uso con clientes"}
        </Boton>
      </div>}
    </section>}
    <form method="post" action={`/api/admin${ruta}/ajustes`} aria-labelledby={titulo} onSubmit={guardar}
      className={["personalidad", "memoria", "consumo"].includes(seccion) ? "grid gap-4" : "hidden"}>
      <h3 id={titulo} className="text-sm font-semibold">Configuración del asistente</h3>
      <fieldset className={seccion === "personalidad" ? "grid gap-2" : "hidden"} disabled={ocupado || seccion !== "personalidad"}>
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
        <AreaTextoContada etiqueta="Personalidad (sin datos de clientes ni credenciales)" name="personalidad" inicial={cfg.personalidad}
          limite={cfg.limitesEstilo?.personalidad ?? 400} />
        <AreaTextoContada etiqueta="Prompt personalizado" name="promptPersonalizado" inicial={cfg.promptPersonalizado}
          limite={cfg.limitesEstilo?.promptPersonalizado ?? 500}
          ayuda="Orienta la cortesía del asistente. Las reglas, acciones permitidas y confirmaciones de reservas las aplica el servidor." />
        <label className="text-sm"><input type="checkbox" name="emojis" defaultChecked={cfg.emojis} /> Permitir emojis</label>
      </fieldset>
      <fieldset className={seccion === "consumo" ? "grid gap-3 sm:grid-cols-2" : "hidden"} disabled={ocupado || seccion !== "consumo"}>
        <legend className="text-sm font-semibold">Límites de consumo (UTC; 0 bloquea el consumo)</legend>
        <Campo etiqueta="Solicitudes por día" name="solicitudesDia" type="number" min={0} max={1000} defaultValue={cfg.solicitudesDia} required />
        <Campo etiqueta="Solicitudes por mes" name="solicitudesMes" type="number" min={0} max={20000} defaultValue={cfg.solicitudesMes} required />
        <Campo etiqueta="Tokens por día" name="tokensDia" type="number" min={0} max={2000000} defaultValue={cfg.tokensDia} required />
        <Campo etiqueta="Tokens por mes" name="tokensMes" type="number" min={0} max={30000000} defaultValue={cfg.tokensMes} required />
      </fieldset>
      {(["memoria", "consumo"] as const).map((grupo) => <fieldset key={grupo} className={seccion === grupo ? "grid gap-3 sm:grid-cols-2" : "hidden"} disabled={ocupado || seccion !== grupo}>
        <legend className="text-sm font-semibold">{grupo === "memoria" ? "Retención de la conversación" : "Protección por cliente"}</legend>
        {limitesChat.filter(([campo]) => campo.startsWith("memoria") === (grupo === "memoria")).map(([campo, etiqueta, min, max]) =>
          <Campo key={campo} etiqueta={etiqueta} name={campo} type="number" min={min} max={max} step={1} defaultValue={cfg[campo]} required />)}
      </fieldset>)}
      <Boton type="submit" className="justify-self-start" cargando={ocupado}>Guardar ajustes</Boton>
    </form>
    {seccion === "voz" && <section className="grid gap-3" aria-labelledby={tituloVoz}>
      <h3 id={tituloVoz} className="font-semibold">Transcripción de WhatsApp</h3>
      <p className="text-sm">Groq usa la clave cifrada de esta barbería para transcribir. El proveedor y el modelo de conversación se conservan.</p>
      <p className="text-sm">Credencial de Groq: {estados[groq?.credencial ?? "sin-clave"]}. Uso de voz: {cfg.vozAutorizada ? "autorizado" : "sin autorizar"}.
        {" "}Recepción en WhatsApp: {datos.vozHabilitada ? "habilitada" : "desactivada en la configuración del chatbot"}.</p>
      {!cfg.datosRealesDisponibles && <p className="text-sm">El servidor todavía no permite tratar datos reales.</p>}
      <form method="post" action={`/api/admin${ruta}/ajustes`} aria-labelledby={tituloVoz} className="grid gap-3" onSubmit={(e) => {
        e.preventDefault();
        const form = new FormData(e.currentTarget);
        void enviar("/ajustes", { modeloVoz: form.get("modeloVoz"), audiosDia: Number(form.get("audiosDia")),
          audiosMes: Number(form.get("audiosMes")) }, "Modelo y cupos de voz guardados.");
      }}>
        <fieldset disabled={ocupado} className="grid gap-2">
          <legend className="text-sm font-semibold">Modelo de transcripción</legend>
          {["whisper-large-v3-turbo", "whisper-large-v3"].map((opcion) => <label key={opcion} className="flex min-h-12 items-center gap-2 text-sm">
            <input type="radio" name="modeloVoz" value={opcion} required defaultChecked={(cfg.modeloVoz ?? "whisper-large-v3-turbo") === opcion} />
            {opcion}
          </label>)}
        </fieldset>
        <fieldset disabled={ocupado} className="grid gap-3 sm:grid-cols-2">
          <legend className="text-sm font-semibold">Cupo de audios (UTC; 0 lo desactiva)</legend>
          <Campo etiqueta="Audios por día" name="audiosDia" type="number" min={0} max={1000} defaultValue={cfg.audiosDia ?? 30} required />
          <Campo etiqueta="Audios por mes" name="audiosMes" type="number" min={0} max={20000} defaultValue={cfg.audiosMes ?? 300} required />
        </fieldset>
        <Boton type="submit" className="justify-self-start" cargando={ocupado}>Guardar ajustes de voz</Boton>
      </form>
      {cfg.vozAutorizada ? <Boton type="button" variante="secundario" className="justify-self-start" disabled={ocupado}
        onClick={() => void enviar("/aprobar-voz", { aprobar: false }, "Autorización de voz retirada.")}>Retirar autorización de voz</Boton>
        : <form method="post" action={`/api/admin${ruta}/aprobar-voz`} aria-label="Autorizar audio de clientes"
          className="grid gap-2" onSubmit={(e) => {
            e.preventDefault();
            if (new FormData(e.currentTarget).has("privacidadConfirmada")) {
              void enviar("/aprobar-voz", { aprobar: true, privacidadConfirmada: true }, "Transcripción con Groq autorizada.");
            }
          }}>
          <label className="flex min-h-12 items-start gap-2 text-sm">
            <input type="checkbox" name="privacidadConfirmada" required />
            Confirmo que revisé las condiciones de privacidad y retención de Groq y que la barbería puede enviar audio de sus clientes para transcribirlo.
          </label>
          <Boton type="submit" variante="secundario" className="justify-self-start"
            disabled={ocupado || !cfg.datosRealesDisponibles || groq?.credencial !== "verificada"}>Autorizar uso de voz con Groq</Boton>
        </form>}
      {consumo.voz && <p className="text-sm" role="status">Hoy: {consumo.voz.dia.solicitudes} intentos y {consumo.voz.dia.segundosAudio ?? 0} segundos enviados.
        {" "}Este mes: {consumo.voz.mes.solicitudes} intentos y {consumo.voz.mes.segundosAudio ?? 0} segundos enviados.</p>}
    </section>}
    {seccion === "simulador" && <ComparadorIa catalogo={catalogo} ruta={ruta} version={cfg.version} max={cfg.maxCaracteres} />}
    <section className={seccion === "simulador" ? "grid gap-2" : "hidden"} aria-label="Conversación ficticia BYOK">
      <h3 className="font-semibold">Conversación ficticia BYOK</h3>
      <p className="text-sm text-tinta-suave">Prueba precios, memoria y una reserva ficticia con la API Key guardada. Usa un guion fijo, no envía WhatsApp y consume el cupo de la barbería. Espera un minuto después de probar la conexión.</p>
      <form action={`/api/admin${ruta}/simular/turno`} method="post" onSubmit={enviarTurno} aria-label="Chat ficticio interactivo" className="grid gap-2">
        <label className="text-sm"><input type="checkbox" name="ficticio" required checked={ficticio}
          onChange={(e) => setFicticio(e.currentTarget.checked)} /> Usaré solo datos inventados y autorizo el consumo con {proveedores[cfg.proveedor].nombre}.</label>
        <Campo etiqueta="Mensaje ficticio" name="mensaje" value={borrador} onChange={(e) => setBorrador(e.currentTarget.value)}
          maxLength={cfg.maxCaracteres} required enterKeyHint="send" disabled={ocupado || !cfg.disponible || cfg.credencial !== "verificada"} />
        <div className="flex flex-wrap gap-2">
          <Boton type="submit" disabled={ocupado || !cfg.disponible || cfg.credencial !== "verificada" || chat.length >= 16}>Enviar mensaje ficticio</Boton>
          <Boton type="button" variante="secundario" disabled={ocupado || !ficticio || !cfg.disponible || cfg.credencial !== "verificada"}
            onClick={() => void simular()}>Ejecutar guion de ejemplo</Boton>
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
          <VistaMensajeWhatsapp texto={turno.respuesta} vista={turno.vista} />
          <p className="text-xs text-tinta-suave">
            {turno.motor === "reglas" ? "Reglas" : proveedores[turno.motor].nombre}
            {turno.fallback && ` · ${turno.fallback === "limite" ? "Cupo agotado" : "Proveedor sin respuesta utilizable"}`}
            {` · Cita: ${turno.cita?.toLowerCase() ?? "sin registrar"}`}
            {turno.ms !== undefined && ` · ${turno.ms} ms`}
          </p>
        </li>)}
      </ol>)}
    </section>
    {(seccion === "diagnostico" || seccion === "consumo") && <section id="consumo-diagnostico" className="grid scroll-mt-4 gap-3 sm:grid-cols-2" aria-label="Consumo y diagnóstico">
      <h3 className="font-semibold sm:col-span-2">Consumo y diagnóstico</h3>
      {seccion === "diagnostico" && <div className="grid min-w-0 gap-2 rounded-lg border border-linea p-3 text-sm sm:col-span-2">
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
        {!!consumo.rendimiento?.contexto?.length && <details><summary>Presupuesto de contexto (bytes promedio antes de compactar)</summary>
          <dl>{consumo.rendimiento.contexto.map(({ parte, promedioBytes, muestras }) => <div key={parte}>
            <dt>{parte === "excedido" ? "Rechazados por contexto" : parte}</dt>
            <dd>{Math.round(parte === "excedido" ? promedioBytes * muestras : promedioBytes)} · {muestras} muestras</dd>
          </div>)}</dl>
        </details>}
        {!!consumo.rendimiento?.erroresIa?.length && <ul>{consumo.rendimiento.erroresIa.map(({ motivo, proveedor, modelo, total }) =>
          <li key={`${proveedor}:${modelo}:${motivo}`}>{proveedor} · {modelo} · {errores[motivo] ?? motivo}: {total}</li>)}</ul>}
      </div>}
      {consumo.modelos?.map((m) => <div key={`${m.origen}:${m.proveedor}:${m.modelo}`} className="rounded-lg border border-linea p-3 text-sm">
        <h4 className="break-words font-semibold">{origenes[m.origen] ?? origenes.historico} · {m.proveedor} · {m.modelo ?? "Sin modelo registrado"}</h4>
        <p>{m.solicitudes} solicitudes · {m.exitos} exitosas registradas · {m.fallos} fallos · {m.entrada + m.salida} tokens medidos</p>
        {m.costoEstimadoUsd > 0 && <p>Estimación: USD {m.costoEstimadoUsd.toLocaleString("es-BO", { maximumFractionDigits: 6 })}</p>}
      </div>)}
      {(["dia", "mes"] as const).map((periodo) => {
        const c = consumo[periodo];
        return <div key={periodo} className="rounded-lg border border-linea p-3 text-sm">
          <h3 className="font-semibold">{periodo === "dia" ? "Uso total de cupo hoy (UTC)" : "Uso total de cupo del mes (UTC)"}</h3>
          <p>{c.solicitudes} solicitudes · {c.exitos} exitosas registradas · {c.fallos} errores · {c.entrada + c.salida} tokens medidos · {c.reservados} comprometidos o sin medición</p>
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
    </section>}
  </div>;
}

function AreaTextoContada({ etiqueta, name, inicial, limite, ayuda }: {
  etiqueta: string; name: string; inicial: string; limite: number; ayuda?: string;
}) {
  const [valor, setValor] = useState(inicial);
  const descripcion = useId();
  return <AreaTexto etiqueta={etiqueta} name={name} value={valor} maxLength={limite}
    aria-describedby={descripcion} onChange={(e) => setValor(e.currentTarget.value)}
    ayuda={<span id={descripcion}>{ayuda && `${ayuda} `}{valor.length} / {limite} caracteres</span>} />;
}

function ComparadorIa({ catalogo, ruta, version, max }: { catalogo: ProveedorCatalogoIa[]; ruta: string; version: number; max: number }) {
  const disponibles = catalogo.filter((p) => p.disponible && p.credencial === "verificada")
    .sort((a, b) => Number(b.proveedor === "groq") - Number(a.proveedor === "groq"));
  const [destinos, setDestinos] = useState<{ proveedor: ProveedorCatalogoIa["proveedor"]; modelo: string }[]>([]);
  const [sesion, setSesion] = useState<string | null>(null);
  const [resultados, setResultados] = useState<{ mensaje: string; respuestas: ResultadoComparacionIa[] }[]>([]);
  const [estado, setEstado] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const cantidad = destinos.length;

  function configurar(proveedor: ProveedorCatalogoIa["proveedor"], modelo: string, autorizar: boolean) {
    setDestinos((anterior) => autorizar ? [...anterior, { proveedor, modelo }]
      : anterior.filter((d) => d.proveedor !== proveedor || d.modelo !== modelo));
    setSesion(null);
    setResultados([]);
  }

  async function comparar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const mensaje = String(form.get("mensaje") ?? "").trim();
    if (!form.has("ficticio") || !cantidad || !mensaje || ocupado) return;
    const id = sesion ?? crypto.randomUUID();
    setSesion(id);
    setOcupado(true);
    setEstado("Consultando las conexiones autorizadas…");
    try {
      const respuesta = await pedirAdmin<{ resultados: ResultadoComparacionIa[] }>(`${ruta}/simular/comparar`, {
        metodo: "POST", cuerpo: { version, sesion: id, mensaje, ficticio: true,
          destinos: destinos.map((d) => ({ ...d, autorizaConsumo: true })) },
      });
      setResultados((anteriores) => [...anteriores, { mensaje, respuestas: respuesta.resultados }]);
      setEstado("Comparación recibida.");
    } catch (error) {
      avisarError(error);
      setEstado("No se pudo completar la comparación.");
    } finally {
      setOcupado(false);
    }
  }

  return <section aria-label="Comparar proveedores" className="grid gap-3 rounded-lg border border-linea p-4">
    <h3 className="font-semibold">Comparar proveedores</h3>
    <p className="text-sm text-tinta-suave">Usa Groq como referencia inicial si tienes una credencial verificada. Cada modelo requiere autorización de consumo y usa el mismo catálogo ficticio con su propia memoria.</p>
    {!disponibles.length ? <p className="text-sm">Verifica una credencial para comparar.</p> : <form onSubmit={comparar} className="grid gap-3">
      <fieldset disabled={ocupado} className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-medium">Autoriza el consumo de hasta cuatro modelos</legend>
        {disponibles.map((p) => <fieldset key={p.proveedor} className="grid min-w-0 gap-1 rounded-md border border-linea p-2">
          <legend className="px-1 text-sm font-semibold">{proveedores[p.proveedor].nombre}</legend>
          {p.modelos.map((m) => {
            const autorizado = destinos.some((d) => d.proveedor === p.proveedor && d.modelo === m.id);
            return <label key={m.id} className="break-words text-sm">
              <input type="checkbox" checked={autorizado} disabled={!autorizado && cantidad >= 4}
                aria-label={`Autorizo consumo con ${proveedores[p.proveedor].nombre}: ${m.id}`}
                onChange={(e) => configurar(p.proveedor, m.id, e.currentTarget.checked)} /> {m.id}
            </label>;
          })}
        </fieldset>)}
      </fieldset>
      <label className="text-sm"><input type="checkbox" name="ficticio" required /> El mensaje solo contiene datos ficticios.</label>
      <Campo etiqueta="Mensaje para todos los destinos" name="mensaje" required maxLength={max} />
      <div className="flex flex-wrap gap-2">
        <Boton type="submit" disabled={!cantidad || ocupado || resultados.length >= 16}>Comparar mensaje</Boton>
        {sesion && <Boton type="button" variante="secundario" disabled={ocupado} onClick={() => { setSesion(null); setResultados([]); }}>Nueva comparación</Boton>}
      </div>
    </form>}
    <p role="status" className="text-sm">{estado}</p>
    {resultados.map(({ mensaje, respuestas }, i) => <div key={i} className="grid gap-2">
      <p className="break-words text-sm"><strong>Cliente ficticio:</strong> {mensaje}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {respuestas.map((r) => <article key={`${r.proveedor}:${r.modelo}`} className="grid min-w-0 gap-2 rounded-lg border border-linea p-3 text-sm">
          <h4 className="break-words font-semibold">{proveedores[r.proveedor].nombre} · {r.modelo}</h4>
          {r.respuesta && <p className="whitespace-pre-wrap break-words">{r.respuesta}</p>}
          {r.error && <p>{r.detalle ?? errores[r.error] ?? r.error}</p>}
          {r.validacion && <p className="text-xs text-tinta-suave">
            {r.intencion ?? "Sin intención de IA"} · {r.operacion ?? "Sin operación"} · {r.validacion === "valida" ? "JSON válido" : "Sin lectura válida"}
            {r.motor === "reglas" && " · Atención por reglas"}
            {r.tokens ? ` · ${r.tokens.entrada} + ${r.tokens.salida} tokens` : " · Tokens no informados"}
            {r.ms !== undefined && ` · Total ${r.ms} ms`}
            {r.proveedorMs !== undefined && ` · Proveedor ${Math.round(r.proveedorMs)} ms`}
          </p>}
        </article>)}
      </div>
    </div>)}
  </section>;
}
