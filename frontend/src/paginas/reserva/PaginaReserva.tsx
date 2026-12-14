import { useParams, useSearchParams } from "react-router";
import { ProveedorBarberia } from "../../core/barberia/contexto/contexto-barberia";
import { useBarberiaRemota } from "../../core/barberia/hooks/use-barberia-remota";
import { obtenerTema } from "../../temas/registro/registro";
import { Cargando } from "../../ui/componentes/Cargando";
import { PaginaNoEncontrado } from "../no-encontrado/PaginaNoEncontrado";
import { EscenarioReserva } from "./EscenarioReserva";

/**
 * /:slug — carga la barbería y elige su tema.
 * ?t=... es el enlace personal que envía el bot de WhatsApp.
 * ?tema=editorial permite previsualizar otro tema sin tocar la base de datos (útil para mostrar diseños a clientes).
 */
export function PaginaReserva() {
  const { slug = "" } = useParams();
  const [parametros] = useSearchParams();
  const { data: barberia, isLoading, error, refetch } = useBarberiaRemota(slug);

  if (isLoading) return <Cargando />;
  if (error && "estado" in error && error.estado === 404) {
    return <PaginaNoEncontrado mensaje="No encontramos esta barbería." />;
  }
  if (error || !barberia) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#0e0f13] px-8 text-center text-white">
        <div>
          <p className="text-white/80">{error?.message ?? "No pudimos cargar la barbería."}</p>
          <button onClick={() => refetch()} className="mt-4 rounded-full bg-white px-5 py-2 font-semibold text-black">
            Reintentar
          </button>
        </div>
      </main>
    );
  }

  const tema = obtenerTema(parametros.get("tema") ?? barberia.tema.id);

  return (
    <ProveedorBarberia barberia={barberia}>
      <EscenarioReserva tema={tema} invitacion={parametros.get("t")} />
    </ProveedorBarberia>
  );
}
