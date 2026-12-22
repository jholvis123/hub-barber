import { Link, useParams } from "react-router";
import { useBarberiaRemota } from "../../core/barberia/use-barberia-remota";
import { Cargando } from "../../ui/componentes/Cargando";
import { PaginaNoEncontrado } from "../no-encontrado/PaginaNoEncontrado";
import { mapasDisponibles } from "./google-maps";
import { Navegacion } from "./Navegacion";

/** /:slug/como-llegar: mapa, ruta y guía hasta la barbería sin salir de la web. */
export function PaginaComoLlegar() {
  const { slug = "" } = useParams();
  const { data: barberia, isLoading, error } = useBarberiaRemota(slug);

  if (isLoading) return <Cargando />;
  if (error && "estado" in error && error.estado === 404) return <PaginaNoEncontrado mensaje="No encontramos esta barbería." />;
  if (!barberia) return <PaginaNoEncontrado mensaje={error?.message ?? "No pudimos cargar la barbería."} />;

  if (!barberia.ubicacion || !mapasDisponibles) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#0e0f13] px-8 text-center text-white">
        <div>
          <p className="text-white/80">{barberia.nombre} todavía no marcó su ubicación en el mapa.</p>
          {barberia.direccion && <p className="mt-2 text-white/60">{barberia.direccion}</p>}
          {barberia.referencias && <p className="mt-1 text-white/50">{barberia.referencias}</p>}
          <Link to={`/${barberia.slug}`} className="mt-6 inline-block rounded-full bg-white px-5 py-2 font-semibold text-black">
            Volver
          </Link>
        </div>
      </main>
    );
  }
  return <Navegacion barberia={barberia} destino={barberia.ubicacion} />;
}
