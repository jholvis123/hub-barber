import { useAgenda } from "../../core/consultas/agenda";
import { useSesion } from "../../core/consultas/use-sesion";
import { sumarDias } from "../../core/utilidades/citas";
import { instanteALocal, localAInstante } from "../../core/utilidades/zona-horaria";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Dato } from "../barberia/PestanaAgenda";
import { FilaCita } from "../barberia/FilaCita";
import { useBarberiaActual } from "../barberia/MarcoBarberia";

/** Resumen del día para el dueño: lo que falta atender y lo que ya entró. */
export function PaginaHoy() {
  const b = useBarberiaActual();
  const { data: admin } = useSesion();
  const zona = b.zonaHoraria;
  const ahora = new Date();
  const hoy = instanteALocal(ahora.toISOString(), zona).slice(0, 10);
  const agenda = useAgenda(b.id, { desde: localAInstante(`${hoy}T00:00`, zona), hasta: localAInstante(`${sumarDias(hoy, 1)}T00:00`, zona) });
  const fecha = new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${hoy}T12:00:00Z`));
  const hora = Number(instanteALocal(ahora.toISOString(), zona).slice(11, 13));
  const saludo = hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches";

  return (
    <div className="flex flex-col gap-5">
      <header>
        <p className="text-sm text-tinta-tenue first-letter:uppercase">{fecha}</p>
        <h1 className="text-2xl font-semibold tracking-tight">
          {saludo}
          {admin ? `, ${admin.nombre.split(" ")[0]}` : ""}
        </h1>
      </header>

      {agenda.isPending ? (
        <Cargando />
      ) : agenda.error ? (
        <ErrorCarga error={agenda.error} alReintentar={() => void agenda.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <Dato titulo="Por atender" valor={agenda.data.resumen.vigentes} />
            <Dato titulo="Atendidas" valor={agenda.data.resumen.completadas} />
            <Dato titulo="Ingreso" valor={agenda.data.resumen.ingresoEstimadoTexto} />
          </div>
          {agenda.data.citas.length === 0 ? (
            <Vacio titulo="Hoy no hay citas">Comparte el enlace de reserva desde Ajustes.</Vacio>
          ) : (
            <section>
              <h2 className="mb-2 text-sm font-semibold">Citas de hoy</h2>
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
