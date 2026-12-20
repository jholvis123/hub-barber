import { useQuery } from "@tanstack/react-query";
import type { TarjetaSellos } from "@bar/shared";
import { obtenerInvitacion } from "../../api/barberias";
import { useBarberia } from "../../barberia/contexto-barberia";
import { useAlmacenReserva } from "../almacen-reserva";

/**
 * Tarjeta de sellos del cliente. Solo se conoce si llegó con el enlace del bot (teléfono verificado):
 * viene en la misma respuesta de la invitación, que ya está en caché.
 */
export function useTarjetaSellos(): TarjetaSellos | null {
  const { slug } = useBarberia();
  const invitacion = useAlmacenReserva((s) => s.invitacion);
  const token = invitacion?.estado === "valida" ? invitacion.token : null;
  const consulta = useQuery({
    queryKey: ["invitacion", slug, token],
    queryFn: () => obtenerInvitacion(slug, token ?? ""),
    enabled: Boolean(token),
    retry: false,
    staleTime: Infinity,
  });
  return token ? (consulta.data?.tarjeta ?? null) : null;
}
