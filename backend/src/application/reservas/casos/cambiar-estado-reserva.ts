import type { Reloj } from "../../compartido/puertos/reloj.js";
import { ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import type { Reserva } from "../../../domain/reservas/reserva.js";
import type { RepositorioReservas } from "../../../domain/reservas/repositorio-reservas.js";
import type { ReservaDto } from "../dto/reserva.dto.js";
import type { EventoReserva, NotificadorReservas } from "../puertos/notificador-reservas.js";
import type { ObtenerReserva } from "./obtener-reserva.js";

/** Base común: cargar la reserva, aplicar una acción del dominio, guardar y devolver el detalle. */
abstract class CambiarEstadoReserva {
  constructor(
    private readonly reservas: RepositorioReservas,
    private readonly obtenerReserva: ObtenerReserva,
    protected readonly reloj: Reloj,
    protected readonly notificador: Pick<NotificadorReservas, "reservaConfirmadaPorCliente" | "reservaCanceladaPorCliente">,
  ) {}

  protected abstract aplicar(reserva: Reserva): void;

  /** Se llama solo si el estado cambió de verdad: tocar "Confirmar" dos veces no avisa dos veces. */
  protected abstract avisar(evento: EventoReserva): Promise<void>;

  async ejecutar(barberiaId: string, reservaId: string): Promise<ReservaDto> {
    const reserva = await this.reservas.buscarPorId(barberiaId, reservaId);
    if (!reserva) throw new ErrorNoEncontrado("La reserva no existe");
    const antes = reserva.estado;
    this.aplicar(reserva);
    await this.reservas.actualizar(reserva);
    if (reserva.estado !== antes) await this.avisar({ barberiaId, reservaId });
    return this.obtenerReserva.ejecutar(barberiaId, reservaId);
  }
}

export class ConfirmarReserva extends CambiarEstadoReserva {
  protected aplicar(reserva: Reserva): void {
    reserva.confirmar(this.reloj.ahora());
  }

  protected avisar(evento: EventoReserva): Promise<void> {
    return this.notificador.reservaConfirmadaPorCliente(evento);
  }
}

export class CancelarReserva extends CambiarEstadoReserva {
  protected aplicar(reserva: Reserva): void {
    reserva.cancelar(this.reloj.ahora());
  }

  protected avisar(evento: EventoReserva): Promise<void> {
    return this.notificador.reservaCanceladaPorCliente(evento);
  }
}
