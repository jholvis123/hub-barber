import type { AgendaAdmin, BarberoAdmin } from "@bar/shared";
import { useId, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { useAgenda } from "../../core/consultas/agenda";
import { useBarberos } from "../../core/consultas/barberos";
import { esFechaAgenda, fechasDeSemana } from "../../core/utilidades/calendario-agenda";
import { sumarDias } from "../../core/utilidades/citas";
import { useRutaBarberia } from "../../core/utilidades/ruta-barberia";
import { instanteALocal, localAInstante } from "../../core/utilidades/zona-horaria";
import { Boton } from "../../ui/componentes/Boton";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { Insignia } from "../../ui/componentes/Insignia";
import { CalendarioCitas } from "./CalendarioCitas";
import { FilaCita } from "./FilaCita";
import { useBarberiaActual } from "./MarcoBarberia";

const formatoDia = new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const formatoSemana = new Intl.DateTimeFormat("es-BO", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const fechaUTC = (fecha: string) => new Date(`${fecha}T12:00:00Z`);
const sinBarberos: BarberoAdmin[] = [];
const vistas = [{ id: "dia", texto: "Día" }, { id: "semana", texto: "Semana" }, { id: "lista", texto: "Lista" }] as const;

export function PestanaAgenda() {
  const b = useBarberiaActual();
  const raiz = useRutaBarberia(b.id);
  const nivel = raiz.startsWith("/barberias/") ? "h2" : "h1";
  const zona = b.zonaHoraria;
  const hoy = instanteALocal(new Date().toISOString(), zona).slice(0, 10);
  const [params, setParams] = useSearchParams();
  const campoFecha = useId();
  const campoBarbero = useId();
  const [citaAbierta, setCitaAbierta] = useState<string | null>(null);
  const origenCita = useRef<HTMLButtonElement>(null);
  const fechaPedida = params.get("fecha");
  const fecha = esFechaAgenda(fechaPedida) ? fechaPedida : hoy;
  const vista = vistas.find(({ id }) => id === params.get("vista"))?.id ?? "dia";
  const semanal = vista === "semana";
  const barberoId = params.get("barbero") ?? undefined;
  const dias = useMemo(() => semanal ? fechasDeSemana(fecha) : [fecha], [fecha, semanal]);
  const primero = dias[0] ?? fecha;
  const ultimo = dias.at(-1) ?? fecha;
  const filtros = {
    desde: localAInstante(`${primero}T00:00`, zona),
    hasta: localAInstante(`${sumarDias(ultimo, 1)}T00:00`, zona),
    barberoId,
  };
  const agenda = useAgenda(b.id, filtros);
  const barberos = useBarberos(b.id);
  const datos = agenda.isPlaceholderData ? undefined : agenda.data;
  const cita = datos?.citas.find((c) => c.id === citaAbierta);
  const titulo = semanal ? formatoSemana.formatRange(fechaUTC(primero), fechaUTC(ultimo)) : formatoDia.format(fechaUTC(fecha));
  const salto = semanal ? 7 : 1;
  const TituloPeriodo = nivel === "h2" ? "h3" : "h2";

  function cerrarDetalle() {
    setCitaAbierta(null);
    requestAnimationFrame(() => origenCita.current?.focus());
  }

  function cambiar(cambios: Partial<Record<"fecha" | "barbero" | "vista", string | undefined>>) {
    setCitaAbierta(null);
    setParams((actuales) => {
      const nuevos = new URLSearchParams(actuales);
      for (const [clave, valor] of Object.entries(cambios)) {
        if (valor) nuevos.set(clave, valor);
        else nuevos.delete(clave);
      }
      return nuevos;
    });
  }

  return (
    <div>
      <Encabezado nivel={nivel} titulo="Agenda" subtitulo="Consulta los horarios y abre una cita para gestionarla." />
      <section aria-labelledby="periodo-agenda" className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-linea bg-tarjeta p-4">
          <div className="min-w-0">
            <div className="mb-2 flex items-baseline gap-2">
              <TituloPeriodo id="periodo-agenda" className="font-editorial text-xl first-letter:uppercase sm:text-2xl">{titulo}</TituloPeriodo>
              {fecha === hoy && !semanal && <Insignia tono="acento">Hoy</Insignia>}
            </div>
            <div className="flex flex-wrap gap-1.5">
              <Boton variante="secundario" className="min-h-11 min-w-11 px-2" onClick={() => cambiar({ fecha: sumarDias(fecha, -salto) })}
                aria-label={semanal ? "Semana anterior" : "Día anterior"}>←</Boton>
              <Boton variante="secundario" className="min-h-11 min-w-11 px-2" onClick={() => cambiar({ fecha: sumarDias(fecha, salto) })}
                aria-label={semanal ? "Semana siguiente" : "Día siguiente"}>→</Boton>
              <Boton variante="secundario" className="min-h-11" onClick={() => cambiar({ fecha: undefined })}>Ir a hoy</Boton>
            </div>
          </div>
          <div className="grid w-full grid-cols-2 items-end gap-2 sm:flex sm:w-auto sm:flex-wrap">
            <div className="grid min-w-0 gap-1 text-xs font-semibold text-tinta-suave">
              <label htmlFor={campoFecha}>Fecha</label>
              <input id={campoFecha} type="date" value={fecha} onChange={(e) => {
                if (esFechaAgenda(e.target.value)) cambiar({ fecha: e.target.value });
              }} className="min-h-11 w-full min-w-0 rounded-lg border border-linea bg-papel px-2 text-base text-tinta sm:text-sm" />
            </div>
            <div className="grid min-w-0 gap-1 text-xs font-semibold text-tinta-suave">
              <label htmlFor={campoBarbero}>Barbero</label>
              <select id={campoBarbero} value={barberoId ?? ""} onChange={(e) => cambiar({ barbero: e.target.value || undefined })}
                className="min-h-11 w-full max-w-52 min-w-0 rounded-lg border border-linea bg-papel px-2 text-base text-tinta sm:text-sm">
                <option value="">Todos los barberos</option>
                {barberos.data?.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </select>
            </div>
            <div role="group" aria-label="Vista de la agenda" className="col-span-2 flex w-fit gap-1 rounded-xl bg-papel p-1">
              {vistas.map(({ id, texto }) => (
                <button key={id} type="button" aria-pressed={vista === id} onClick={() => cambiar({ vista: id === "dia" ? undefined : id })}
                  className="inline-flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-tinta-suave hover:bg-tarjeta aria-pressed:bg-tarjeta aria-pressed:font-bold aria-pressed:text-acento-oscuro">
                  {texto}
                </button>
              ))}
            </div>
          </div>
        </div>

        {agenda.error ? <ErrorCarga error={agenda.error} alReintentar={() => void agenda.refetch()} /> : !datos ? <Cargando texto="Cargando citas…" /> : (
          <>
            {vista === "lista" ? (
              datos.citas.length === 0 ? <Vacio titulo="Sin citas este día" /> : (
                <ul className="rounded-xl border border-linea bg-tarjeta">
                  {datos.citas.map((c) => <FilaCita key={c.id} barberiaId={b.id} cita={c} zona={zona} moneda={b.moneda} />)}
                </ul>
              )
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-tinta-suave">
                  <p role="status">{datos.citas.length} {datos.citas.length === 1 ? "cita" : "citas"} en {semanal ? "esta semana" : "este día"}</p>
                  <p>{semanal ? "Selecciona un día para verlo en detalle." : "Selecciona una cita para ver sus acciones."}</p>
                </div>
                <CalendarioCitas key={`${vista}-${primero}-${barberoId ?? ""}`} citas={datos.citas} dias={dias} fecha={fecha} hoy={hoy}
                  zona={zona} barberos={barberos.data ?? sinBarberos} barberoId={barberoId} abrirCita={(id, origen) => {
                    origenCita.current = origen;
                    setCitaAbierta(id);
                  }}
                  abrirDia={(dia) => cambiar({ fecha: dia, vista: undefined })} />
              </>
            )}
            <ResumenAgenda resumen={datos.resumen} />
          </>
        )}
      </section>
      {cita && (
        <Dialogo abierto hoja titulo="Detalle de la cita" alCerrar={cerrarDetalle}
          pie={<Boton variante="secundario" onClick={cerrarDetalle}>Cerrar detalle</Boton>}>
          <p className="mb-3 text-sm text-tinta-suave first-letter:uppercase">{formatoDia.format(fechaUTC(instanteALocal(cita.inicio, zona).slice(0, 10)))}</p>
          <ul className="rounded-xl border border-linea">
            <FilaCita barberiaId={b.id} cita={cita} zona={zona} moneda={b.moneda} />
          </ul>
          {cita.notas && <p className="mt-4 break-words text-sm text-tinta-suave"><strong>Notas: </strong>{cita.notas}</p>}
        </Dialogo>
      )}
    </div>
  );
}

function ResumenAgenda({ resumen }: { resumen: AgendaAdmin["resumen"] }) {
  const datos = [
    { titulo: "Por atender", valor: resumen.vigentes },
    { titulo: "Atendidas", valor: resumen.completadas },
    { titulo: "No vinieron", valor: resumen.noAsistio },
    { titulo: "Canceladas", valor: resumen.canceladas },
    { titulo: "Ingreso estimado", valor: resumen.ingresoEstimadoTexto },
  ];
  return (
    <dl aria-label="Resumen del período" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-linea bg-linea sm:grid-cols-5">
      {datos.map(({ titulo, valor }) => (
        <div key={titulo} className="bg-tarjeta px-3 py-2.5 last:col-span-2 sm:last:col-span-1">
          <dt className="text-xs text-tinta-suave">{titulo}</dt>
          <dd className="break-words text-base font-semibold tabular-nums">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}
