import type { Reloj } from "../../../compartido/contratos/reloj.js";
import { ErrorNoEncontrado } from "../../../compartido/reglas/error-dominio.js";
import type { Reserva } from "../reglas/reserva.js";
import type { RepositorioReservas } from "../reglas/repositorio-reservas.js";
import type { ReservaDto } from "../contratos/reserva.dto.js";
import type { EventoReserva, NotificadorReservas } from "../contratos/notificador-reservas.js";
import type { ObtenerReserva } from "./obtener-reserva.js";

/**
 * Base común: cargar la reserva, aplicar una acción del dominio, guardar y devolver el detalle.
 * Estos casos de uso los usa el cliente (botones de WhatsApp o enlace de gestión en la web);
 * la barbería cambia sus citas desde el panel, con AdministrarAgenda.
 */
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
