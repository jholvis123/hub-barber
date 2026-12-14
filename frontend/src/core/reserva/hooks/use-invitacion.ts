import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { obtenerInvitacion } from "../../api/endpoints/barberias";
import { useBarberia } from "../../barberia/contexto/contexto-barberia";
import { useAlmacenReserva } from "../estado/almacen-reserva";

/**
 * Si el cliente llegó desde el enlace del bot (?t=...), lo valida y rellena su nombre y WhatsApp.
 * Debe usarse después de iniciar el flujo (iniciar limpia el estado).
 */
export function useInvitacion(token: string | null) {
  const { slug } = useBarberia();
  const listo = useAlmacenReserva((s) => s.pasos.length > 0);
  const actual = useAlmacenReserva((s) => s.invitacion);
  const aplicar = useAlmacenReserva((s) => s.aplicarInvitacion);

  const consulta = useQuery({
    queryKey: ["invitacion", slug, token],
    queryFn: () => obtenerInvitacion(slug, token ?? ""),
    enabled: Boolean(token),
    retry: false,
    staleTime: Infinity,
  });

  useEffect(() => {
    if (!token || !listo || actual) return;
    if (consulta.data) {
      aplicar({ estado: "valida", token, telefono: consulta.data.telefono }, consulta.data.nombre);
    } else if (consulta.isError) {
      aplicar({ estado: "vencida" }, null);
    }
  }, [token, listo, actual, consulta.data, consulta.isError, aplicar]);
}
