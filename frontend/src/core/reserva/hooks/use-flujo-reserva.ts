import { useBarberia } from "../../barberia/contexto/contexto-barberia";
import { useAlmacenReserva } from "../estado/almacen-reserva";

/**
 * Todo lo que un tema necesita para mostrar y mover el flujo de reserva.
 * Los temas usan este hook; nunca tocan la API ni el almacén directamente.
 */
export function useFlujoReserva() {
  const barberia = useBarberia();
  const s = useAlmacenReserva();

  const paso = s.pasos[s.indice] ?? "barbero";
  const barbero = barberia.barberos.find((b) => b.id === s.barberoId) ?? null;
  const servicio = barberia.servicios.find((x) => x.id === s.servicioId) ?? null;
  const serviciosDelBarbero = barbero
    ? barberia.servicios.filter((x) => barbero.servicioIds.includes(x.id))
    : barberia.servicios;

  // Pasos visibles para la barra de progreso (sin "confirmado").
  const pasosVisibles = s.pasos.filter((p) => p !== "confirmado");

  return {
    barberia,
    paso,
    numeroPaso: Math.min(s.indice + 1, pasosVisibles.length),
    totalPasos: pasosVisibles.length,
    direccion: s.direccion,
    puedeRetroceder: s.indice > 0 && paso !== "confirmado",

    barbero,
    servicio,
    serviciosDelBarbero,
    fecha: s.fecha,
    horario: s.horario,
    cliente: s.cliente,
    /** null = llegó sin enlace del bot. */
    invitacion: s.invitacion,
    reserva: s.reserva,

    avanzar: s.avanzar,
    retroceder: s.retroceder,
    elegirServicio: s.elegirServicio,
    elegirFecha: s.elegirFecha,
    elegirHorario: s.elegirHorario,
    actualizarCliente: s.actualizarCliente,

    /** Elige barbero. Si la barbería no tiene paso de servicio, se asigna el primero que ofrece el barbero. */
    elegirBarbero(barberoId: string) {
      const elegido = barberia.barberos.find((b) => b.id === barberoId);
      if (!elegido) return;
      const sinPasoServicio = !s.pasos.includes("servicio");
      const conserva = s.servicioId !== null && elegido.servicioIds.includes(s.servicioId);
      const porDefecto = sinPasoServicio ? (elegido.servicioIds[0] ?? null) : conserva ? s.servicioId : null;
      s.elegirBarbero(barberoId, porDefecto);
    },
  };
}
