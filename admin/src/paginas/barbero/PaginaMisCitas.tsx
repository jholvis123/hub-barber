import type { AgendaBarberoPanel } from "@bar/shared";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useId, useState } from "react";
import { useSearchParams } from "react-router";
import { accesoBarberoApi } from "../../core/api/acceso-barbero";
import { useSesion } from "../../core/consultas/use-sesion";
import { esFechaAgenda, fechasDeSemana } from "../../core/utilidades/calendario-agenda";
import { ESTADOS_CITA } from "../../core/utilidades/citas";
import { instanteALocal } from "../../core/utilidades/zona-horaria";
import { Boton } from "../../ui/componentes/Boton";
import { Dialogo } from "../../ui/componentes/Dialogo";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";
import { BarraAgenda, fechaUTC, formatoDiaAgenda, vistasAgenda, type VistaAgenda } from "../barberia/BarraAgenda";
import { CalendarioCitas } from "../barberia/CalendarioCitas";

type Cita = AgendaBarberoPanel["citas"][number];

export function PaginaMisCitas() {
  const { data: sesion } = useSesion();
  const [params, setParams] = useSearchParams();
  const [citaAbierta, setCitaAbierta] = useState<string | null>(null);
  const titulo = useId();
  const fechaPedida = params.get("fecha");
  const dia = esFechaAgenda(fechaPedida) ? fechaPedida : undefined;
  const vista = vistasAgenda.find(({ id }) => id === params.get("vista"))?.id ?? "semana";
  const periodo = vista === "semana" ? "semana" : "dia";
  const agenda = useQuery({
    queryKey: ["mi-agenda", sesion?.id, dia, periodo],
    queryFn: () => accesoBarberoApi.agenda(dia, periodo),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const datos = agenda.data;
  // El servidor fija el día de hoy en la zona horaria de la barbería.
  const fecha = dia ?? datos?.hoy;
  const dias = fecha ? periodo === "semana" ? fechasDeSemana(fecha) : [fecha] : [];
  const cita = agenda.isPlaceholderData ? undefined : datos?.citas.find(({ id }) => id === citaAbierta);

  function cambiar(fecha?: string, modo: VistaAgenda = vista) {
    setCitaAbierta(null);
    setParams((actuales) => {
      const nuevos = new URLSearchParams(actuales);
      if (fecha) nuevos.set("fecha", fecha);
      else nuevos.delete("fecha");
      if (modo !== "semana") nuevos.set("vista", modo);
      else nuevos.delete("vista");
      return nuevos;
    });
  }

  return (
    <div className="min-w-0 space-y-4">
      <Encabezado titulo="Mis citas" subtitulo="Tu agenda de trabajo, con los horarios y servicios de tus citas." />
      <section aria-labelledby={fecha && datos ? titulo : undefined} className="min-w-0 space-y-3">
        {agenda.error ? <ErrorCarga error={agenda.error} alReintentar={() => void agenda.refetch()} />
          : !datos || !fecha ? <Cargando texto="Cargando tu agenda…" /> : (
            <>
              <BarraAgenda tituloId={titulo} fecha={fecha} hoy={datos.hoy} dias={dias} vista={vista}
                cambiarFecha={(nueva) => cambiar(nueva)} cambiarVista={(modo) => cambiar(dia, modo)}>
                <input type="date" aria-label="Ir a una fecha" value={fecha}
                  onChange={(e) => { if (esFechaAgenda(e.currentTarget.value)) cambiar(e.currentTarget.value); }}
                  className="min-h-11 min-w-0 rounded-lg border border-linea bg-papel px-2 text-base text-tinta sm:text-sm" />
              </BarraAgenda>
              {agenda.isPlaceholderData ? <Cargando texto="Cargando citas del período…" /> : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-tinta-suave">
                    <p role="status">{datos.citas.length} {datos.citas.length === 1 ? "cita" : "citas"} en {vista === "semana" ? "esta semana" : "este día"}</p>
                    {vista === "semana" && <p>Selecciona un día para abrirlo. <span className="lg:hidden">Desliza para ver toda la semana.</span></p>}
                  </div>
                  {vista === "lista" ? (
                    datos.citas.length ? <ol className="divide-y divide-linea rounded-xl border border-linea bg-tarjeta">
                      {datos.citas.map((item) => <li key={item.id}><ResumenCita cita={item} zona={datos.zonaHoraria} /></li>)}
                    </ol> : <Vacio titulo="Sin citas este día">Cuando te asignen una cita, aparecerá aquí.</Vacio>
                  ) : (
                    <CalendarioCitas key={`${vista}-${fecha}`} agendaPersonal="Tu agenda"
                      citas={datos.citas.map((item) => ({ ...item, cliente: { nombre: item.cliente }, servicio: { nombre: item.servicio } }))}
                      dias={dias} fecha={fecha} hoy={datos.hoy} zona={datos.zonaHoraria}
                      abrirDia={(nueva) => cambiar(nueva, "dia")} abrirCita={(id) => setCitaAbierta(id)} />
                  )}
                </>
              )}
            </>
          )}
      </section>
      <Dialogo abierto={!!cita} hoja titulo="Detalle de la cita" alCerrar={() => setCitaAbierta(null)}
        pie={<Boton variante="secundario" onClick={() => setCitaAbierta(null)}>Cerrar</Boton>}>
        {datos && cita && <>
          <p className="mb-3 text-sm text-tinta-suave first-letter:uppercase">
            {formatoDiaAgenda.format(fechaUTC(instanteALocal(cita.inicio, datos.zonaHoraria).slice(0, 10)))}
          </p>
          <div className="rounded-xl border border-linea"><ResumenCita cita={cita} zona={datos.zonaHoraria} /></div>
        </>}
      </Dialogo>
    </div>
  );
}

function ResumenCita({ cita, zona }: { cita: Cita; zona: string }) {
  const estado = ESTADOS_CITA[cita.estado];
  const hora = (iso: string) => instanteALocal(iso, zona).slice(11);
  return (
    <div className="flex items-start gap-4 p-4">
      <div className="w-20 shrink-0 rounded-lg bg-papel px-2.5 py-2 text-sm font-semibold tabular-nums">
        <time dateTime={cita.inicio}>{hora(cita.inicio)}</time>
        <span className="block text-xs font-normal text-tinta-suave">a <time dateTime={cita.fin}>{hora(cita.fin)}</time></span>
      </div>
      <div className="flex min-w-0 flex-1 flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold break-words">{cita.cliente ?? "Cliente sin nombre"}</p>
          <p className="mt-0.5 text-sm text-tinta-suave">{cita.servicio}</p>
        </div>
        <Insignia tono={estado.tono}>{estado.texto}</Insignia>
      </div>
    </div>
  );
}
