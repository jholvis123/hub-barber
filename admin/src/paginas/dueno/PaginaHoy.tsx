import { Link } from "react-router";
import { useAgenda } from "../../core/consultas/agenda";
import { useSesion } from "../../core/consultas/use-sesion";
import { sumarDias } from "../../core/utilidades/citas";
import { instanteALocal, localAInstante } from "../../core/utilidades/zona-horaria";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { FilaCita } from "../barberia/FilaCita";
import { useBarberiaActual } from "../barberia/MarcoBarberia";
import { PagosPorVerificar } from "../adelantos/PagosPorVerificar";

const formatoFecha = new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Resumen del día para el dueño: lo que falta atender y lo que ya entró. */
export function PaginaHoy() {
  const b = useBarberiaActual();
  const { data: admin } = useSesion();
  const zona = b.zonaHoraria;
  const ahora = new Date();
  const horaLocal = instanteALocal(ahora.toISOString(), zona);
  const hoy = horaLocal.slice(0, 10);
  const agenda = useAgenda(b.id, { desde: localAInstante(`${hoy}T00:00`, zona), hasta: localAInstante(`${sumarDias(hoy, 1)}T00:00`, zona) });
  const fecha = formatoFecha.format(new Date(`${hoy}T12:00:00Z`));
  const hora = Number(horaLocal.slice(11, 13));
  const saludo = hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches";
  const resumen = agenda.data?.resumen;

  return (
    <div className="flex flex-col gap-5">
      <header className="panel-destacado overflow-hidden rounded-3xl">
        <div className="flex flex-wrap items-end justify-between gap-5 px-5 py-6 sm:px-8 sm:py-8">
          <div className="min-w-0">
            <h1 className="panel-titulo">{saludo}{admin ? `, ${admin.nombre.split(" ")[0]}` : ""}</h1>
            <p className="mt-2 text-sm font-medium opacity-80 first-letter:uppercase">{fecha}</p>
            {!b.activa && <p className="mt-3 text-xs font-bold">Las reservas en línea están desactivadas</p>}
          </div>
          <Link to="agenda" className="inline-flex min-h-11 items-center rounded-xl bg-black/15 px-4 text-sm font-bold hover:bg-black/25">Abrir agenda</Link>
        </div>
        <dl className="grid grid-cols-3 gap-2 px-4 pb-4 sm:px-6 sm:pb-6">
          {[
            { titulo: "Por atender", valor: resumen?.vigentes },
            { titulo: "Atendidas", valor: resumen?.completadas },
            { titulo: "Cobrado", valor: resumen?.cobradoTexto },
          ].map(({ titulo, valor }) => (
            <div key={titulo} className="min-w-0 rounded-2xl bg-black/15 px-3 py-2.5">
              <dt className="text-xs font-semibold opacity-85">{titulo}</dt>
              <dd className="mt-1 break-words font-cifra text-xl sm:text-2xl">{valor ?? "—"}</dd>
            </div>
          ))}
        </dl>
      </header>

      <PagosPorVerificar barberiaId={b.id} />

      {agenda.isPending ? (
        <Cargando />
      ) : agenda.error ? (
        <ErrorCarga error={agenda.error} alReintentar={() => void agenda.refetch()} />
      ) : (
        <>
          {agenda.data.citas.length === 0 ? (
            <Vacio titulo="Hoy no hay citas">Las reservas de hoy aparecerán aquí.</Vacio>
          ) : (
            <section>
              <h2 className="mb-3 font-editorial text-2xl">Citas de hoy</h2>
              <ul className="overflow-hidden rounded-2xl border border-linea bg-tarjeta">
                {agenda.data.citas.map((c) => (
                  <FilaCita key={c.id} barberiaId={b.id} cita={c} zona={zona} moneda={b.moneda} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
