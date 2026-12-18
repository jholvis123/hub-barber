import { useDeferredValue, useState } from "react";
import { Link } from "react-router";
import { IconoPanel } from "../../app/EstructuraPanel";
import { useBarberias } from "../../core/consultas/barberias";
import { Encabezado } from "../../ui/componentes/Encabezado";
import { Cargando, ErrorCarga, Vacio } from "../../ui/componentes/Estados";
import { Insignia } from "../../ui/componentes/Insignia";

export function PaginaBarberias() {
  const { data, isPending, error, refetch } = useBarberias();
  const [busqueda, setBusqueda] = useState("");
  const filtro = useDeferredValue(busqueda.trim().toLocaleLowerCase("es"));
  const visibles = filtro ? data?.filter((b) => `${b.nombre} ${b.slug}`.toLocaleLowerCase("es").includes(filtro)) : data;
  const activas = data?.filter((b) => b.activa).length ?? 0;

  return (
    <>
      <Encabezado
        titulo="Barberías"
        subtitulo="Gestiona los locales, sus equipos y el estado de sus reservas."
        acciones={
          <Link to="/barberias/nueva" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-acento px-4 text-sm font-semibold text-sobre-acento hover:opacity-90">
            <span aria-hidden="true">+</span> Nueva barbería
          </Link>
        }
      />
      {isPending ? (
        <Cargando />
      ) : error ? (
        <ErrorCarga error={error} alReintentar={() => void refetch()} />
      ) : data.length === 0 ? (
        <Vacio titulo="Todavía no hay barberías">Crea la primera y luego carga sus servicios y barberos.</Vacio>
      ) : (
        <section aria-labelledby="directorio" className="rounded-2xl border border-linea bg-tarjeta">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-linea px-4 py-5 sm:px-6">
            <div>
              <h2 id="directorio" className="font-editorial text-2xl">Directorio de locales</h2>
              <p className="mt-1 text-sm text-tinta-suave">{data.length} en total · {activas} con reservas habilitadas</p>
            </div>
            <label className="grid w-full gap-1 text-xs font-semibold text-tinta-suave sm:w-60">
              Buscar barbería
              <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Nombre o enlace" className="min-h-11 rounded-lg border border-linea bg-papel px-3 text-sm font-normal text-tinta" />
            </label>
          </div>
          {visibles?.length ? (
            <ul className="divide-y divide-linea">
              {visibles.map((b) => (
                <li key={b.id}>
                  <Link to={`/barberias/${b.id}`} className="grid gap-4 px-4 py-4 hover:bg-papel/70 focus-visible:outline-offset-[-3px] sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(17rem,0.8fr)] md:items-center">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-acento-suave text-acento-oscuro"><IconoPanel nombre="locales" /></span>
                      <div className="min-w-0 flex-1">
                        <p className="break-words font-semibold">{b.nombre}</p>
                        <p className="truncate text-xs text-tinta-suave">/{b.slug}</p>
                      </div>
                      <Insignia tono={b.activa ? "exito" : "alerta"}>{b.activa ? "Activa" : "Inactiva"}</Insignia>
                    </div>
                    <dl className="grid grid-cols-3 gap-2 text-xs text-tinta-suave md:border-l md:border-linea md:pl-5">
                      <div><dt>Barberos</dt><dd className="text-base font-semibold text-tinta tabular-nums">{b.totales.barberosActivos}</dd></div>
                      <div><dt>Servicios</dt><dd className="text-base font-semibold text-tinta tabular-nums">{b.totales.serviciosActivos}</dd></div>
                      <div><dt>Citas próximas</dt><dd className="text-base font-semibold text-tinta tabular-nums">{b.totales.reservasProximas}</dd></div>
                    </dl>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <p role="status" className="p-6 text-sm text-tinta-suave">No encontramos barberías con ese nombre o enlace.</p>}
        </section>
      )}
    </>
  );
}
