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
  credencial: "Revisa la API Key y el acceso de la cuenta al modelo.", "429": "El proveedor rechazó la llamada por límite de frecuencia.",
  "no-disponible": "No se pudo contactar al proveedor.", timeout: "El proveedor tardó demasiado en responder.",
  "respuesta-invalida": "El proveedor devolvió una respuesta que no se pudo usar.",
  limite: "La barbería agotó su límite diario o mensual.", "pausa-proveedor": "Espera a que termine la pausa del proveedor.",
  contexto: "El contexto supera el límite por llamada.", "configuracion-cambio": "La configuración cambió antes de la llamada.",
};
const limitesChat = [
  ["mensajesMinuto", "Mensajes por cliente por minuto", 1, 5],
  ["consultasClienteDia", "Consultas de IA por cliente al día", 1, 30],
  ["maxCaracteres", "Caracteres por mensaje", 100, 1000],
  ["salidaMaxima", "Tokens de salida por respuesta", 64, 300],
  ["memoriaMensajes", "Mensajes recientes de contexto", 0, 10],
  ["pausaAbusoMinutos", "Minutos de pausa por abuso reiterado", 1, 15],
] as const;
const bloqueos: Record<string, string> = {
  frecuencia: "Frecuencia de mensajes", longitud: "Longitud del mensaje", concurrencia: "Turno en curso",
  pausa: "Chat en pausa por abuso", abuso: "Pausas iniciadas por abuso reiterado",
  "cuota-cliente": "Cupo individual de IA", "cuota-barberia": "Cupo de IA de la barbería", politica: "Política del asistente",
};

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

  return <div className="grid gap-4">
    <p className="text-sm"><strong>Credencial:</strong> {estados[cfg.credencial]}. {cfg.pausada && "Proveedor en pausa temporal. "}
      {cfg.datosReales && cfg.datosRealesDisponibles ? "Uso con clientes aprobado." : "Solo se pueden ejecutar pruebas ficticias; WhatsApp responde por reglas."}</p>
    {!cfg.disponible && <p className="text-sm text-tinta-suave">El servidor aún no tiene configurado el cifrado de claves.</p>}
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
          min={min} max={max} step={1} defaultValue={cfg[campo] ?? max} required />)}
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
      {simulacion && <ol className="grid gap-2">
        {simulacion.turnos.map((turno, indice) => <li key={indice} className="grid min-w-0 gap-1 rounded-lg border border-linea p-3 text-sm">
          <p><strong>Cliente ficticio:</strong> {turno.mensaje}</p>
          <p className="whitespace-pre-wrap break-words">{turno.respuesta}</p>
          <p className="text-xs text-tinta-suave">
            {turno.motor === "reglas" ? "Reglas" : proveedores[turno.motor].nombre}
            {turno.fallback && ` · ${turno.fallback === "limite" ? "Cupo agotado" : "Proveedor sin respuesta utilizable"}`}
            {` · Cita: ${turno.cita?.toLowerCase() ?? "sin registrar"}`}
          </p>
        </li>)}
      </ol>}
    </section>
    <section id="consumo-diagnostico" className="grid scroll-mt-4 gap-3 sm:grid-cols-2" aria-label="Consumo y diagnóstico">
      <h3 className="font-semibold sm:col-span-2">Consumo y diagnóstico</h3>
      {(["dia", "mes"] as const).map((periodo) => {
        const c = consumo[periodo];
        return <div key={periodo} className="rounded-lg border border-linea p-3 text-sm">
          <h3 className="font-semibold">{periodo === "dia" ? "Hoy (UTC)" : "Mes en curso (UTC)"}</h3>
          <p>{c.solicitudes} solicitudes · {c.entrada + c.salida} tokens medidos · {c.reservados} comprometidos o sin medición · {c.fallos} errores</p>
          {c.ultimoError && <p>{errores[c.ultimoError] ?? "Error del proveedor"}</p>}
        </div>;
      })}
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
