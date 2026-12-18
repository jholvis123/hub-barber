import { useSearchParams } from "react-router";
import { useAgenda } from "../../core/consultas/agenda";
import { useBarberos } from "../../core/consultas/barberos";
import { sumarDias } from "../../core/utilidades/citas";
import { useRutaBarberia } from "../../core/utilidades/ruta-barberia";
import { instanteALocal, localAInstante } from "../../core/utilidades/zona-horaria";
import { Boton } from "../../ui/componentes/Boton";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { FilaCita } from "./FilaCita";
import { useBarberiaActual } from "./MarcoBarberia";

const formatoDia = new Intl.DateTimeFormat("es-BO", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Agenda de un día en la hora de la barbería. */
export function PestanaAgenda() {
  const b = useBarberiaActual();
  const raiz = useRutaBarberia(b.id);
  const zona = b.zonaHoraria;
  const hoy = instanteALocal(new Date().toISOString(), zona).slice(0, 10);
  const [params, setParams] = useSearchParams();
  const fecha = params.get("fecha") ?? hoy;
  const barberoId = params.get("barbero") ?? undefined;
  const cambiar = (clave: string, valor: string | undefined) =>
    setParams((p) => {
      const nuevo = new URLSearchParams(p);
      if (valor) nuevo.set(clave, valor);
      else nuevo.delete(clave);
      return nuevo;
    });

  const filtro = { desde: localAInstante(`${fecha}T00:00`, zona), hasta: localAInstante(`${sumarDias(fecha, 1)}T00:00`, zona), barberoId };
  const agenda = useAgenda(b.id, filtro);
  const barberos = useBarberos(b.id);
  const titulo = formatoDia.format(new Date(`${fecha}T12:00:00Z`));

  return (
    <div className="flex flex-col gap-5">
      <Encabezado nivel={raiz.startsWith("/barberias/") ? "h2" : "h1"} titulo="Agenda" subtitulo="Consulta y actualiza las citas por día y por barbero." />
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-linea bg-tarjeta p-3 sm:p-4">
        <Boton variante="secundario" className="min-h-11" onClick={() => cambiar("fecha", sumarDias(fecha, -1))} aria-label="Día anterior">
          ←
        </Boton>
        <Boton variante="secundario" className="min-h-11" onClick={() => cambiar("fecha", sumarDias(fecha, 1))} aria-label="Día siguiente">
          →
        </Boton>
        <h3 className="mx-2 font-editorial text-xl first-letter:uppercase">{titulo}</h3>
        {fecha !== hoy && (
          <Boton variante="fantasma" pequeno onClick={() => cambiar("fecha", undefined)}>
            Hoy
          </Boton>
        )}
        <div className="flex w-full gap-2 sm:ml-auto sm:w-auto">
          <input
            type="date"
            aria-label="Elegir fecha"
            value={fecha}
            onChange={(e) => e.target.value && cambiar("fecha", e.target.value)}
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-linea bg-papel px-2 text-base sm:flex-none sm:text-sm"
          />
          <select
            aria-label="Filtrar por barbero"
            value={barberoId ?? ""}
            onChange={(e) => cambiar("barbero", e.target.value || undefined)}
            className="min-h-11 min-w-0 flex-1 rounded-lg border border-linea bg-papel px-2 text-base sm:flex-none sm:text-sm"
          >
            <option value="">Todos los barberos</option>
            {barberos.data?.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      {agenda.isPending ? (
        <Cargando />
      ) : agenda.error ? (
        <ErrorCarga error={agenda.error} alReintentar={() => void agenda.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 sm:gap-3">
            <Dato titulo="Por atender" valor={agenda.data.resumen.vigentes} />
            <Dato titulo="Atendidas" valor={agenda.data.resumen.completadas} />
            <Dato titulo="No vinieron" valor={agenda.data.resumen.noAsistio} />
            <Dato titulo="Canceladas" valor={agenda.data.resumen.canceladas} />
            <Dato titulo="Ingreso estimado" valor={agenda.data.resumen.ingresoEstimadoTexto} />
          </div>
          {agenda.data.citas.length === 0 ? (
            <Vacio titulo="Sin citas este día" />
          ) : (
            <ul className={`overflow-hidden rounded-xl border border-linea bg-tarjeta transition-opacity ${agenda.isPlaceholderData ? "opacity-60" : ""}`}>
              {agenda.data.citas.map((c) => (
                <FilaCita key={c.id} barberiaId={b.id} cita={c} zona={zona} moneda={b.moneda} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

function Dato({ titulo, valor }: { titulo: string; valor: string | number }) {
  return (
    <div className="rounded-xl border border-linea bg-tarjeta px-4 py-3">
      <p className="text-xs text-tinta-tenue">{titulo}</p>
      <p className="text-xl font-semibold tabular-nums">{valor}</p>
    </div>
  );
}
