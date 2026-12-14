import { useQuery } from "@tanstack/react-query";
import { consultarDisponibilidad } from "../../api/endpoints/barberias";
import { useBarberia } from "../../barberia/contexto/contexto-barberia";
import { useAlmacenReserva } from "../estado/almacen-reserva";

/** Horarios del barbero y servicio elegidos para la fecha elegida. Se refresca cada 30 s. */
export function useDisponibilidad() {
  const { slug } = useBarberia();
  const { barberoId, servicioId, fecha } = useAlmacenReserva();
  const listo = Boolean(barberoId && servicioId && fecha);

  return useQuery({
    queryKey: ["disponibilidad", slug, barberoId, servicioId, fecha],
    queryFn: () => consultarDisponibilidad(slug, { barberoId: barberoId!, servicioId: servicioId!, fecha: fecha! }),
    enabled: listo,
    refetchInterval: 30_000,
    staleTime: 10_000,
  });
}
