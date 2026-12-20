import type { TarjetaSellos } from "@bar/shared";
import { pedirAdmin } from "./cliente";

export const sellosApi = {
  /** Tarjeta del cliente de una cita (para ofrecer el premio al cobrar). */
  deReserva: (barberiaId: string, reservaId: string) =>
    pedirAdmin<{ tarjeta: TarjetaSellos | null }>(`/barberias/${barberiaId}/reservas/${reservaId}/tarjeta`),
  /** Sello por una visita sin reserva. */
  sumarManual: (barberiaId: string, clienteId: string) =>
    pedirAdmin<{ tarjeta: TarjetaSellos }>(`/barberias/${barberiaId}/clientes/${clienteId}/sellos`, { metodo: "POST" }),
};
