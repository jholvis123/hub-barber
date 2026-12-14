import { useMutation, useQueryClient } from "@tanstack/react-query";
import { crearReserva } from "../../api/endpoints/barberias";
import { useBarberia } from "../../barberia/contexto/contexto-barberia";
import { useAlmacenReserva } from "../estado/almacen-reserva";

/** Envía la reserva. Si el horario se ocupó mientras tanto, refresca la disponibilidad. */
export function useCrearReserva() {
  const { slug } = useBarberia();
  const clienteQuery = useQueryClient();
  const s = useAlmacenReserva();

  return useMutation({
    mutationFn: () => {
      if (!s.barberoId || !s.servicioId || !s.horario) throw new Error("Faltan datos de la reserva");
      return crearReserva(slug, {
        barberoId: s.barberoId,
        servicioId: s.servicioId,
        inicio: s.horario.inicio,
        cliente: { telefono: s.cliente.telefono, nombre: s.cliente.nombre.trim() || undefined },
        invitacion: s.invitacion?.estado === "valida" ? s.invitacion.token : undefined,
      });
    },
    onSuccess: (reserva) => s.finalizar(reserva),
    onError: () => clienteQuery.invalidateQueries({ queryKey: ["disponibilidad", slug] }),
  });
}
