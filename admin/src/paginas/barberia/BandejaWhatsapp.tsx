import type { HiloBandejaWhatsapp, MensajeBandejaWhatsapp } from "@bar/shared";
import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { pedirAdmin } from "../../core/api/cliente";
import { avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { AreaTexto } from "../../ui/componentes/Campo";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Tarjeta } from "../../ui/componentes/Tarjeta";
import { useBarberiaActual } from "./MarcoBarberia";

const fecha = new Intl.DateTimeFormat("es-BO", { dateStyle: "short", timeStyle: "short" });
const origenes: Record<string, string> = { cliente: "Cliente", automatico: "Automático", "humano-app": "WhatsApp Business", "humano-panel": "Panel", historial: "Historial importado" };
const estados: Record<string, string> = {
  sent: "Enviado", delivered: "Entregado", read: "Leído", failed: "Fallido", aceptado: "Aceptado por Meta",
  enviando: "En curso", "sin-confirmar": "Envío no confirmado",
};

export function PaginaBandejaWhatsapp() {
  return <BandejaWhatsapp barberiaId={useBarberiaActual().id} />;
}

export function BandejaWhatsapp({ barberiaId, permiteReiniciarMemoria = false }: { barberiaId: string; permiteReiniciarMemoria?: boolean }) {
  const [id, setId] = useState("");
  const ruta = `/barberias/${barberiaId}/whatsapp/bandeja`;
  const clave = ["whatsapp-bandeja", barberiaId];
  const consulta = useInfiniteQuery({ queryKey: clave, initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => pedirAdmin<{ hilos: HiloBandejaWhatsapp[]; disponible: boolean; puedeReactivar: boolean; siguiente: string | null }>(
      pageParam ? `${ruta}?${new URLSearchParams({ despues: pageParam })}` : ruta),
    getNextPageParam: (pagina) => pagina.siguiente ?? undefined,
    refetchInterval: 10_000, refetchIntervalInBackground: false });
  const hilos = Array.from(new Map(consulta.data?.pages.flatMap((p) => p.hilos).map((h) => [h.id, h])).values());
  return <div id="bandeja-whatsapp">
    <Tarjeta titulo="Conversaciones de WhatsApp" descripcion="Solicitudes de atención, mensajes nuevos y estado de cada conversación.">
      {consulta.isPending && <Cargando texto="Cargando conversaciones…" />}
      {consulta.isError && <ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} />}
      {consulta.data?.pages[0]?.disponible === false && <p className="text-sm">La bandeja no está disponible. Consulta al administrador de BarberHub.</p>}
      {consulta.data?.pages[0]?.disponible && <div className="grid gap-4 lg:grid-cols-[minmax(10rem,1fr)_minmax(0,2fr)]">
        <ul className="grid max-h-64 content-start gap-2 overflow-auto" aria-label="Conversaciones">
          {hilos.map((hilo) => <li key={hilo.id}>
            <button type="button" aria-pressed={id === hilo.id} onClick={() => setId(hilo.id)}
              className="w-full rounded-lg border border-linea px-3 py-2 text-left text-sm aria-pressed:bg-papel">
              <strong>{hilo.cliente}</strong>
              <span className="block text-tinta-suave">{hilo.solicitada ? "Pidió atención" : hilo.pausada ? "En pausa" : "Automática"} · {fecha.format(new Date(hilo.actividadEn))}</span>
            </button>
          </li>)}
          {!hilos.length && <li className="text-sm">Todavía no hay conversaciones para este número.</li>}
          {consulta.hasNextPage && <li><Boton type="button" variante="secundario" cargando={consulta.isFetchingNextPage}
            onClick={() => void consulta.fetchNextPage()}>Más conversaciones</Boton></li>}
        </ul>
        {id && <Conversacion key={id} ruta={`${ruta}/${id}`} clave={[...clave, id]} claveLista={clave} manual={!consulta.data.pages[0].puedeReactivar}
          reiniciarMemoria={permiteReiniciarMemoria ? `/barberias/${barberiaId}/whatsapp/ia/memoria/${id}/reiniciar` : undefined} />}
      </div>}
    </Tarjeta>
  </div>;
}

function Conversacion({ ruta, clave, claveLista, manual, reiniciarMemoria }: {
  ruta: string; clave: string[]; claveLista: string[]; manual: boolean; reiniciarMemoria?: string;
}) {
  const titulo = useId();
  const cache = useQueryClient();
  const [texto, setTexto] = useState("");
  const [operacion, setOperacion] = useState(() => crypto.randomUUID());
  const [resultado, setResultado] = useState("");
  const [duracion, setDuracion] = useState<15 | 30 | 60 | undefined>();
  const [confirmarReinicio, setConfirmarReinicio] = useState(false);
  const consulta = useInfiniteQuery({
    queryKey: clave, initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => pedirAdmin<{ hilo: HiloBandejaWhatsapp; ventana: boolean; mensajes: MensajeBandejaWhatsapp[]; anterior: string | null }>(
      pageParam ? `${ruta}?${new URLSearchParams({ antes: pageParam })}` : ruta,
    ),
    getNextPageParam: (pagina) => pagina.anterior ?? undefined,
    refetchInterval: 10_000, refetchIntervalInBackground: false,
  });
  const refrescar = () => Promise.all([cache.invalidateQueries({ queryKey: clave, exact: true }),
    cache.invalidateQueries({ queryKey: claveLista, exact: true }), cache.invalidateQueries({ queryKey: ["whatsapp-pendientes", claveLista[1]] })]);
  const accion = useMutation({
    mutationFn: (cuerpo: { accion: "pausar" | "reanudar"; minutos?: 15 | 30 | 60 }) =>
      pedirAdmin(`${ruta}/atencion`, { metodo: "POST", cuerpo }),
    onSuccess: refrescar, onError: avisarError,
  });
  const enviar = useMutation({
    mutationFn: () => pedirAdmin(`${ruta}/responder`, { metodo: "POST", cuerpo: { texto, operacion } }),
    onSuccess: () => { setTexto(""); setOperacion(crypto.randomUUID()); setResultado("Respuesta registrada. Consulta su estado abajo."); },
    onError: (error) => { setResultado("No se confirmó la respuesta. Revisa el estado en la conversación."); avisarError(error); },
    onSettled: refrescar,
  });
  const reiniciar = useMutation({
    mutationFn: (destino: string) => pedirAdmin(destino, { metodo: "POST", cuerpo: { confirmar: true } }),
    onSuccess: () => { setConfirmarReinicio(false); setResultado("La memoria del bot se reinició."); },
    onError: avisarError,
  });
  if (consulta.isPending) return <Cargando texto="Cargando mensajes…" />;
  if (consulta.isError) return <ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} />;
  const { hilo, ventana } = consulta.data.pages[0]!;
  const mensajes = [...consulta.data.pages].reverse().flatMap((p) => p.mensajes);
  return <section className="grid min-w-0 gap-3" aria-labelledby={titulo}>
    <h3 id={titulo} className="font-semibold">{hilo.cliente}</h3>
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span>{manual ? "Modo manual de la barbería" : hilo.humana ? "Atención humana" : hilo.pausada ? "Pausa temporal" : "Atención automática"}</span>
      {hilo.pausaHasta && !hilo.humana && hilo.pausada && <time dateTime={hilo.pausaHasta}>
        Hasta {fecha.format(new Date(hilo.pausaHasta))}
      </time>}
      {!manual && !hilo.humana && <label className="flex items-center gap-2">
        Duración de la pausa
        <select className="rounded-md border border-linea bg-papel p-2" value={duracion ?? ""}
          onChange={(e) => setDuracion(e.target.value ? Number(e.target.value) as 15 | 30 | 60 : undefined)}>
          <option value="">Hasta reactivación manual</option>
          <option value="15">15 minutos</option><option value="30">30 minutos</option><option value="60">60 minutos</option>
        </select>
      </label>}
      {!hilo.humana && !manual && <Boton type="button" variante="secundario" cargando={accion.isPending}
        onClick={() => accion.mutate({ accion: "pausar", minutos: duracion })}>{duracion ? "Pausar chatbot" : "Tomar conversación"}</Boton>}
      {hilo.solicitada && <Boton type="button" variante="secundario" cargando={accion.isPending}
        onClick={() => accion.mutate({ accion: "pausar" })}>Tomar solicitud</Boton>}
      {!manual && hilo.pausada && <Boton type="button" variante="secundario" cargando={accion.isPending}
        onClick={() => accion.mutate({ accion: "reanudar" })}>Reactivar chatbot</Boton>}
    </div>
    {reiniciarMemoria && <details className="text-sm">
      <summary className="cursor-pointer font-medium">Reiniciar memoria del bot</summary>
      <form method="post" action={`/api/admin${reiniciarMemoria}`} aria-label="Reiniciar memoria del bot" className="mt-2 grid gap-2"
        onSubmit={(e) => { e.preventDefault(); if (confirmarReinicio && !reiniciar.isPending) reiniciar.mutate(reiniciarMemoria); }}>
        <label><input type="checkbox" name="confirmar" checked={confirmarReinicio} required
          onChange={(e) => setConfirmarReinicio(e.currentTarget.checked)} /> Borrar el contexto y el borrador del bot para este cliente. Las reservas y la bandeja se conservan.</label>
        <Boton type="submit" variante="secundario" className="justify-self-start" cargando={reiniciar.isPending}>Reiniciar memoria</Boton>
      </form>
    </details>}
    {consulta.hasNextPage && <Boton variante="secundario" cargando={consulta.isFetchingNextPage} onClick={() => void consulta.fetchNextPage()}>Cargar mensajes anteriores</Boton>}
    <ol className="grid max-h-96 gap-2 overflow-auto" aria-label="Historial de la conversación">
      {mensajes.map((m) => <li key={m.id} className="min-w-0 rounded-lg border border-linea bg-papel p-2 text-sm">
        <p className="text-xs text-tinta-suave">{origenes[m.origen] ?? m.origen} · <time dateTime={m.fecha}>{fecha.format(new Date(m.fecha))}</time>
          {m.estado && ` · ${estados[m.estado] ?? m.estado}`}{m.codigo && ` (${m.codigo})`}</p>
        <p className="whitespace-pre-wrap break-words">{m.texto}</p>
      </li>)}
    </ol>
    {ventana ? <form method="post" className="grid gap-2" aria-label="Respuesta manual de WhatsApp" onSubmit={(e) => {
      e.preventDefault();
      if (!enviar.isPending && texto.trim()) { setResultado(""); enviar.mutate(); }
    }}>
      <AreaTexto etiqueta="Respuesta manual" name="texto" value={texto} required maxLength={1500}
        disabled={enviar.isPending} onChange={(e) => { setTexto(e.target.value); setOperacion(crypto.randomUUID()); }} />
      <Boton type="submit" cargando={enviar.isPending}>Enviar respuesta</Boton>
    </form> : <p className="text-sm">La ventana de atención está cerrada. Para responder aquí, espera un nuevo mensaje del cliente.</p>}
    <p role="status" className="text-sm">{resultado}</p>
  </section>;
}
