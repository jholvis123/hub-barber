import { Link } from "react-router";
import { useAgenda } from "../../core/consultas/agenda";
import { useSesion } from "../../core/consultas/use-sesion";
import { sumarDias } from "../../core/utilidades/citas";
import { instanteALocal, localAInstante } from "../../core/utilidades/zona-horaria";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { FilaCita } from "../barberia/FilaCita";
import { useBarberiaActual } from "../barberia/MarcoBarberia";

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
      <header className="overflow-hidden rounded-2xl bg-lateral text-white">
        <div className="flex flex-wrap items-end justify-between gap-5 px-5 py-6 sm:px-8 sm:py-8">
          <div className="min-w-0">
            <h1 className="panel-titulo">{saludo}{admin ? `, ${admin.nombre.split(" ")[0]}` : ""}</h1>
            <p className="mt-2 text-sm text-white/75 first-letter:uppercase">{fecha}</p>
            {!b.activa && <p className="mt-3 text-xs font-semibold text-acento-suave">Las reservas en línea están desactivadas</p>}
          </div>
          <Link to="/mi/agenda" className="panel-accion lg:border-white/30 lg:text-white lg:hover:bg-white/10">Abrir agenda</Link>
        </div>
        <dl className="grid grid-cols-2 gap-y-4 border-t border-white/20 px-5 py-5 sm:grid-cols-3 sm:px-8">
          {[
            { titulo: "Por atender", valor: resumen?.vigentes },
            { titulo: "Atendidas", valor: resumen?.completadas },
            { titulo: "Ingreso estimado", valor: resumen?.ingresoEstimadoTexto },
          ].map(({ titulo, valor }) => (
            <div key={titulo} className="min-w-0 pr-3 last:col-span-2 sm:last:col-span-1">
              <dt className="text-xs text-white/75">{titulo}</dt>
              <dd className="mt-1 break-words text-xl font-semibold tabular-nums sm:text-2xl">{valor ?? "—"}</dd>
            </div>
          ))}
        </dl>
      </header>

      {agenda.isPending ? (
        <Cargando />
      ) : agenda.error ? (
        <ErrorCarga error={agenda.error} alReintentar={() => void agenda.refetch()} />
      ) : (
        <>
          {agenda.data.citas.length === 0 ? (
            <Vacio titulo="Hoy no hay citas">Comparte el enlace de reserva desde Ajustes.</Vacio>
          ) : (
            <section>
              <h2 className="mb-3 font-editorial text-2xl">Citas de hoy</h2>
              <ul className="overflow-hidden rounded-xl border border-linea bg-tarjeta">
                {agenda.data.citas.map((c) => (
                  <FilaCita key={c.id} barberiaId={b.id} cita={c} zona={zona} />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
