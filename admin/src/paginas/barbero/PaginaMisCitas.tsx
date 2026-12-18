import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { accesoBarberoApi } from "../../core/api/acceso-barbero";
import { useSesion } from "../../core/consultas/use-sesion";
import { ESTADOS_CITA } from "../../core/utilidades/citas";
import { instanteALocal } from "../../core/utilidades/zona-horaria";
import { Boton } from "../../ui/componentes/Boton";
import { Campo } from "../../ui/componentes/Campo";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";

const formatoDia = new Intl.DateTimeFormat("es-BO", {
  weekday: "long", day: "numeric", month: "long", timeZone: "UTC",
});

export function PaginaMisCitas() {
  const { data: sesion } = useSesion();
  const [dia, setDia] = useState<string>();
  const agenda = useQuery({
    queryKey: ["mi-agenda", sesion?.id, dia],
    queryFn: () => accesoBarberoApi.agenda(dia),
    refetchInterval: 60_000,
  });
  const datos = agenda.data;

  return (
    <div className="space-y-5">
      <header>
        <p className="text-xs font-semibold tracking-wide text-acento uppercase">Mi agenda</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Mis citas</h1>
        <p className="mt-1 text-sm text-tinta-suave">Tus horarios, clientes y servicios del día.</p>
      </header>
      <div className="flex flex-wrap items-end gap-2">
        <Campo etiqueta="Día de la agenda" name="dia" type="date" className="min-h-12 text-base"
          value={dia ?? datos?.fecha ?? ""} onChange={(e) => setDia(e.target.value || undefined)} />
        <Boton variante="secundario" className="min-h-12" onClick={() => setDia(undefined)} disabled={!dia}>Volver a hoy</Boton>
      </div>
      {agenda.isPending ? <Cargando /> : agenda.isError ? (
        <ErrorCarga error={agenda.error} alReintentar={() => void agenda.refetch()} />
      ) : (
        <section aria-labelledby="citas-del-dia" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="citas-del-dia" className="text-sm font-semibold first-letter:uppercase">
              {agenda.data.fecha === agenda.data.hoy && "Hoy · "}
              {formatoDia.format(new Date(`${agenda.data.fecha}T12:00:00Z`))}
            </h2>
            <p role="status" className="text-sm text-tinta-suave">
              {agenda.data.citas.length} {agenda.data.citas.length === 1 ? "cita" : "citas"}
            </p>
          </div>
          {agenda.data.citas.length === 0 ? (
            <Vacio titulo="Sin citas asignadas">Las citas que te asignen para este día aparecerán aquí.</Vacio>
          ) : (
            <ol className="divide-y divide-linea rounded-xl border border-linea bg-tarjeta">
              {agenda.data.citas.map((cita) => {
                const estado = ESTADOS_CITA[cita.estado];
                const hora = (iso: string) => instanteALocal(iso, agenda.data.zonaHoraria).slice(11);
                return (
                  <li key={cita.id} className="flex items-start gap-4 px-4 py-4 sm:gap-6">
                    <div className="w-14 shrink-0 text-sm font-semibold tabular-nums">
                      <time dateTime={cita.inicio}>{hora(cita.inicio)}</time>
                      <span className="block text-xs font-normal text-tinta-suave">a <time dateTime={cita.fin}>{hora(cita.fin)}</time></span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold break-words">{cita.cliente ?? "Cliente sin nombre"}</p>
                      <p className="mt-0.5 text-sm text-tinta-suave">{cita.servicio}</p>
                      <div className="mt-2"><Insignia tono={estado.tono}>{estado.texto}</Insignia></div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
