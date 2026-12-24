import { useState, type ReactNode } from "react";
import type { DiaFicha, FichaBot, TramoFicha } from "../../core/api/guion-bot";
import { useFichaBot, useGuardarFichaBot, useRecordatorioRedes } from "../../core/consultas/guion-bot";
import { avisar, avisarError } from "../../ui/avisos/avisos";
import { Boton } from "../../ui/componentes/Boton";
import { AreaTexto, Campo } from "../../ui/componentes/Campo";
import { Cargando, ErrorCarga } from "../../ui/componentes/Estados";
import { Interruptor } from "../../ui/componentes/Interruptor";
import { Tarjeta } from "../../ui/componentes/Tarjeta";

const DIAS: [DiaFicha, string][] = [
  ["lunes", "Lunes"], ["martes", "Martes"], ["miercoles", "Miércoles"], ["jueves", "Jueves"], ["viernes", "Viernes"], ["sabado", "Sábado"], ["domingo", "Domingo"],
];
const NOMBRE_DATO: Record<string, string> = {
  horario: "Horario del local", direccion: "Dirección", pagos: "Formas de pago", feriados: "Feriados", adelanto: "Adelanto",
  factura: "Factura", tolerancia: "Tolerancia de llegada", sinCita: "Atención sin cita", domicilio: "Servicio a domicilio",
  referencias: "Referencias para llegar (en Ubicación)", parqueo: "Parqueo", redes: "Redes sociales", promociones: "Promociones",
};
const PAGOS: [keyof NonNullable<FichaBot["pagos"]>, string][] = [["efectivo", "Efectivo"], ["qr", "QR"], ["tarjeta", "Tarjeta"], ["transferencia", "Transferencia"]];
const semanaVacia = (): Record<DiaFicha, TramoFicha | null> => Object.fromEntries(DIAS.map(([d]) => [d, null])) as Record<DiaFicha, TramoFicha | null>;

/** Lo que el bot sabe de la barbería. Sin un dato, el bot no lo inventa: ofrece preguntar al equipo. */
export function SeccionFichaBot({ barberiaId }: { barberiaId: string }) {
  const consulta = useFichaBot(barberiaId);
  if (consulta.isPending) return <Tarjeta titulo="Ficha para el bot de WhatsApp"><Cargando /></Tarjeta>;
  if (consulta.isError) return <Tarjeta titulo="Ficha para el bot de WhatsApp"><ErrorCarga error={consulta.error} alReintentar={() => void consulta.refetch()} /></Tarjeta>;
  return <FormularioFicha key={JSON.stringify(consulta.data.ficha)} barberiaId={barberiaId} datos={consulta.data} />;
}

function FormularioFicha({ barberiaId, datos }: { barberiaId: string; datos: NonNullable<ReturnType<typeof useFichaBot>["data"]> }) {
  const [f, setF] = useState<FichaBot>(datos.ficha);
  const guardar = useGuardarFichaBot(barberiaId);
  const cambiar = <K extends keyof FichaBot>(clave: K, valor: FichaBot[K]) => setF((x) => ({ ...x, [clave]: valor }));
  const horario = f.horario ?? semanaVacia();
  const tramo = (dia: DiaFicha, t: TramoFicha | null) => cambiar("horario", { ...horario, [dia]: t });
  const sinNulos = (texto: string) => texto.trim() || null;
  const faltan = datos.faltantes.obligatorios;
  const horarioMal = DIAS.some(([d]) => { const t = horario[d]; return t && t.abre >= t.cierra; });

  return (
    <Tarjeta
      titulo="Ficha para el bot de WhatsApp"
      descripcion="El bot responde con estos datos. Si falta uno, no lo inventa: le dice al cliente que lo consulta con el equipo."
    >
      <form
        id="ficha-bot"
        className="flex scroll-mt-4 flex-col gap-6"
        onSubmit={(e) => {
          e.preventDefault();
          if (horarioMal) return avisar("Revisa el horario: la hora de cierre debe ser después de la de apertura.", "error");
          const limpia = { ...f, preguntas: f.preguntas.map((p) => ({ ...p, frases: p.frases.map((x) => x.trim()).filter((x) => x.length >= 3) })) };
          guardar.mutate(limpia, { onSuccess: () => avisar("Ficha guardada"), onError: avisarError });
        }}
      >
        {faltan.length > 0 && (
          <p role="status" className="rounded-lg border border-alerta/40 bg-alerta-suave px-4 py-3 text-sm text-alerta">
            Faltan datos importantes: <strong>{faltan.map((d) => NOMBRE_DATO[d] ?? d).join(", ")}</strong>. Mientras falten, el bot responde
            «no tengo ese dato» y ofrece preguntar al equipo.
          </p>
        )}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">Horario del local</legend>
          {DIAS.map(([dia, nombre]) => {
            const t = horario[dia];
            return (
              <div key={dia} className="flex flex-wrap items-center gap-3">
                <span className="w-24 text-sm">{nombre}</span>
                <Interruptor activo={!!t} etiqueta={`${nombre} abierto`} ocultarEtiqueta
                  alCambiar={(on) => tramo(dia, on ? { abre: "09:00", cierra: "20:00" } : null)} />
                {t ? (
                  <>
                    <input type="time" aria-label={`${nombre} abre`} value={t.abre} onChange={(e) => tramo(dia, { ...t, abre: e.target.value })}
                      className="min-h-10 rounded-lg border border-linea bg-tarjeta px-2 text-sm" />
                    <span className="text-xs text-tinta-tenue">a</span>
                    <input type="time" aria-label={`${nombre} cierra`} value={t.cierra} onChange={(e) => tramo(dia, { ...t, cierra: e.target.value })}
                      className="min-h-10 rounded-lg border border-linea bg-tarjeta px-2 text-sm" />
                    {t.abre >= t.cierra && <span className="text-xs text-peligro">Revisa las horas</span>}
                  </>
                ) : <span className="text-xs text-tinta-tenue">Cerrado</span>}
              </div>
            );
          })}
        </fieldset>

        <Lista
          titulo="Feriados (días cerrados)"
          filas={f.feriados}
          nuevo={{ fecha: "", nombre: "" }}
          alCambiar={(v) => cambiar("feriados", v)}
          render={(fila, poner) => (
            <>
              <Campo etiqueta="Fecha" type="date" value={fila.fecha} onChange={(e) => poner({ ...fila, fecha: e.target.value })} required />
              <Campo etiqueta="Motivo" value={fila.nombre} maxLength={60} onChange={(e) => poner({ ...fila, nombre: e.target.value })} required />
            </>
          )}
        />

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">Formas de pago</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {PAGOS.map(([clave, nombre]) => (
              <Interruptor key={clave} etiqueta={nombre} activo={!!f.pagos?.[clave]}
                alCambiar={(on) => cambiar("pagos", { efectivo: false, qr: false, tarjeta: false, transferencia: false, ...f.pagos, [clave]: on })} />
            ))}
          </div>
        </fieldset>

        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">Políticas</legend>
          <SiNo etiqueta="¿Piden adelanto para reservar?" valor={f.adelanto?.pide ?? null}
            alCambiar={(v) => cambiar("adelanto", v === null ? null : { pide: v, montoCentavos: v ? f.adelanto?.montoCentavos ?? null : null })} />
          {f.adelanto?.pide && (
            <Campo etiqueta="Monto del adelanto (Bs)" type="number" min={1} step="0.5" value={f.adelanto.montoCentavos ? f.adelanto.montoCentavos / 100 : ""}
              onChange={(e) => cambiar("adelanto", { pide: true, montoCentavos: e.target.value ? Math.round(Number(e.target.value) * 100) : null })} />
          )}
          <SiNo etiqueta="¿Emiten factura?" valor={f.factura} alCambiar={(v) => cambiar("factura", v)} />
          <SiNo etiqueta="¿Atienden sin cita?" valor={f.sinCita} alCambiar={(v) => cambiar("sinCita", v)} />
          <SiNo etiqueta="¿Van a domicilio?" valor={f.domicilio} alCambiar={(v) => cambiar("domicilio", v)} />
          <Campo etiqueta="Tolerancia de llegada (minutos)" type="number" min={0} max={120} value={f.toleranciaMin ?? ""}
            ayuda="Vacío: el bot no promete esperar." onChange={(e) => cambiar("toleranciaMin", e.target.value === "" ? null : Number(e.target.value))} />
        </fieldset>

        <fieldset className="grid gap-3 sm:grid-cols-2">
          <legend className="mb-2 text-sm font-semibold">Cómo llegar</legend>
          <p className="text-xs text-tinta-tenue sm:col-span-2">
            La dirección, el punto en el mapa, las referencias y la foto de la entrada se cargan en la tarjeta <a className="underline" href="#ubicacion">Ubicación</a>.
          </p>
          <AreaTexto etiqueta="Parqueo" maxLength={300} value={f.parqueo ?? ""} placeholder="Hay parqueo público a media cuadra."
            onChange={(e) => cambiar("parqueo", sinNulos(e.target.value))} />
          {!datos.direccion && <p className="text-xs text-alerta sm:col-span-2">Falta la dirección: cárgala en la tarjeta Ubicación.</p>}
        </fieldset>

        <fieldset className="grid gap-3 sm:grid-cols-3">
          <legend className="mb-2 text-sm font-semibold">Redes sociales</legend>
          <Campo etiqueta="Instagram" maxLength={60} value={f.redes.instagram ?? ""} placeholder="@mibarberia"
            onChange={(e) => cambiar("redes", { ...f.redes, instagram: sinNulos(e.target.value) })} />
          <Campo etiqueta="Facebook" maxLength={120} value={f.redes.facebook ?? ""} placeholder="facebook.com/mibarberia"
            onChange={(e) => cambiar("redes", { ...f.redes, facebook: sinNulos(e.target.value) })} />
          <Campo etiqueta="TikTok" maxLength={60} value={f.redes.tiktok ?? ""} placeholder="@mibarberia"
            onChange={(e) => cambiar("redes", { ...f.redes, tiktok: sinNulos(e.target.value) })} />
          <div className="sm:col-span-3">
            <Interruptor etiqueta="Invitar a seguir nuestras redes" activo={f.invitarRedes !== false}
              deshabilitado={!f.redes.instagram && !f.redes.facebook && !f.redes.tiktok}
              descripcion={!f.redes.instagram && !f.redes.facebook && !f.redes.tiktok
                ? "Carga al menos una red para activarlo."
                : "Cuando se confirma una cita, el bot le manda al cliente un mensaje con los enlaces a tus redes. Como mucho una vez cada 30 días por cliente."}
              alCambiar={(on) => cambiar("invitarRedes", on)} />
          </div>
          <div className="sm:col-span-3">
            <RecordatorioRedes barberiaId={barberiaId} activo={f.recordatorioRedes === true}
              sinRedes={!f.redes.instagram && !f.redes.facebook && !f.redes.tiktok}
              alCambiar={(on) => cambiar("recordatorioRedes", on)} />
          </div>
        </fieldset>

        <Lista
          titulo="Promociones"
          filas={f.promociones}
          maximo={10}
          nuevo={{ titulo: "", detalle: "", hasta: null }}
          alCambiar={(v) => cambiar("promociones", v)}
          render={(fila, poner) => (
            <>
              <Campo etiqueta="Título" maxLength={80} value={fila.titulo} onChange={(e) => poner({ ...fila, titulo: e.target.value })} required />
              <Campo etiqueta="Detalle" maxLength={300} value={fila.detalle} onChange={(e) => poner({ ...fila, detalle: e.target.value })} />
              <Campo etiqueta="Hasta (opcional)" type="date" value={fila.hasta ?? ""} onChange={(e) => poner({ ...fila, hasta: e.target.value || null })} />
            </>
          )}
        />

        <Lista
          titulo="Preguntas propias de la barbería"
          ayuda="Preguntas que solo tiene tu barbería. El bot responde con tu texto cuando el cliente escribe algo parecido."
          filas={f.preguntas}
          maximo={20}
          nuevo={{ pregunta: "", frases: [], respuesta: "" }}
          alCambiar={(v) => cambiar("preguntas", v)}
          render={(fila, poner) => (
            <>
              <Campo etiqueta="Pregunta" maxLength={120} value={fila.pregunta} placeholder="¿Tienen wifi?" required
                onChange={(e) => poner({ ...fila, pregunta: e.target.value })} />
              <Campo etiqueta="Otras formas de preguntarlo (separadas por coma)" value={fila.frases.join(", ")} placeholder="hay wifi, clave del wifi"
                onChange={(e) => poner({ ...fila, frases: e.target.value.split(",").map((x) => x.trimStart()).filter((x, i, a) => x || i === a.length - 1).slice(0, 10) })} />
              <AreaTexto etiqueta="Respuesta" maxLength={600} value={fila.respuesta} required onChange={(e) => poner({ ...fila, respuesta: e.target.value })} />
            </>
          )}
        />

        <div className="flex justify-end">
          <Boton type="submit" cargando={guardar.isPending}>Guardar ficha</Boton>
        </div>
      </form>
    </Tarjeta>
  );
}

function SiNo({ etiqueta, valor, alCambiar }: { etiqueta: string; valor: boolean | null; alCambiar: (v: boolean | null) => void }) {
  return (
    <label className="flex flex-col gap-1.5 text-xs font-semibold text-tinta-suave">
      {etiqueta}
      <select className="min-h-11 rounded-lg border border-linea bg-tarjeta px-3 text-sm font-normal text-tinta"
        value={valor === null ? "" : valor ? "si" : "no"} onChange={(e) => alCambiar(e.target.value === "" ? null : e.target.value === "si")}>
        <option value="">Sin dato (el bot lo consulta)</option>
        <option value="si">Sí</option>
        <option value="no">No</option>
      </select>
    </label>
  );
}

function Lista<T>({ titulo, ayuda, filas, nuevo, maximo = 60, alCambiar, render }: {
  titulo: string; ayuda?: string; filas: T[]; nuevo: T; maximo?: number; alCambiar: (filas: T[]) => void;
  render: (fila: T, poner: (fila: T) => void) => ReactNode;
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-sm font-semibold">{titulo}</legend>
      {ayuda && <p className="-mt-1 text-xs text-tinta-tenue">{ayuda}</p>}
      {filas.map((fila, i) => (
        <div key={i} className="grid items-end gap-3 rounded-lg border border-linea p-3 sm:grid-cols-[1fr_1fr_auto]">
          {render(fila, (x) => alCambiar(filas.map((y, j) => (j === i ? x : y))))}
          <Boton type="button" variante="secundario" pequeno onClick={() => alCambiar(filas.filter((_, j) => j !== i))}>Quitar</Boton>
        </div>
      ))}
      {filas.length < maximo && (
        <div><Boton type="button" variante="secundario" pequeno onClick={() => alCambiar([...filas, nuevo])}>Agregar</Boton></div>
      )}
    </fieldset>
  );
}

const fechaEnvio = new Intl.DateTimeFormat("es", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** El recordatorio del día 1: interruptor, cuántos clientes lo recibirían y el aviso de que Meta lo cobra. */
function RecordatorioRedes({ barberiaId, activo, sinRedes, alCambiar }: {
  barberiaId: string; activo: boolean; sinRedes: boolean; alCambiar: (on: boolean) => void;
}) {
  const resumen = useRecordatorioRedes(barberiaId).data;
  const sinPlantilla = resumen && !resumen.plantillaLista;
  return (
    <div className="grid gap-3">
      <Interruptor etiqueta="Recordatorio mensual" activo={activo} deshabilitado={sinRedes && !activo}
        descripcion={sinRedes ? "Carga al menos una red para activarlo."
          : "El día 1 de cada mes, a las 10:00, a los clientes que no reservaron el mes anterior: tu tarjeta de redes con los botones «Ver nuestras redes», «Reservar cita» y «No recibir más»."}
        alCambiar={alCambiar} />
      {activo && resumen && (
        <div className="grid gap-3 rounded-xl border border-linea p-4">
          <p className="text-xs text-tinta-tenue">Próximo envío · {fechaEnvio.format(new Date(resumen.proximoEnvio))}</p>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-papel p-3"><p className="text-2xl font-bold">{resumen.destinatarios}</p><p className="text-xs text-tinta-tenue">clientes lo recibirían hoy</p></div>
            <div className="rounded-lg bg-papel p-3"><p className="text-2xl font-bold">{resumen.bajas}</p><p className="text-xs text-tinta-tenue">pidieron no recibir más</p></div>
          </div>
          <p className="text-xs text-alerta">Es una plantilla de Marketing de WhatsApp: Meta cobra cada mensaje enviado.</p>
          {sinPlantilla && <p className="text-xs text-alerta">Falta la plantilla «Recordatorio de redes»: créala y asóciala en la sección WhatsApp. Sin ella no se envía nada.</p>}
          <p className="text-xs text-tinta-tenue">No lo reciben: quien reservó desde el mes pasado o tiene una cita próxima, quien tocó «No recibir más» y quien recibió algo de tus redes hace menos de 25 días.</p>
        </div>
      )}
    </div>
  );
}
