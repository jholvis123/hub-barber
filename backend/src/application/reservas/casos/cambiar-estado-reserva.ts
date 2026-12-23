import type { Reloj } from "../../compartido/puertos/reloj.js";
import { ErrorNoEncontrado, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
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
    protected readonly notificador: Pick<NotificadorReservas, "reservaConfirmada" | "reservaCanceladaPorCliente">,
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

/** El cliente no puede confirmar una cita cuyo adelanto la barbería aún no verificó. */
export class AdelantoPendiente extends ErrorReglaNegocio {
  constructor() { super("Tu cita se confirma cuando la barbería verifique tu adelanto."); }
}

export class ConfirmarReserva extends CambiarEstadoReserva {
  private adelantos?: { pendiente(barberiaId: string, reservaId: string): Promise<boolean> };

  /** Se conecta después de crear el caso: el cobro de adelantos depende de las reservas. */
  conAdelantos(adelantos: { pendiente(barberiaId: string, reservaId: string): Promise<boolean> }): this {
    this.adelantos = adelantos;
    return this;
  }

  override async ejecutar(barberiaId: string, reservaId: string): Promise<ReservaDto> {
    if (await this.adelantos?.pendiente(barberiaId, reservaId)) throw new AdelantoPendiente();
    return super.ejecutar(barberiaId, reservaId);
  }

  protected aplicar(reserva: Reserva): void {
    reserva.confirmar(this.reloj.ahora());
  }

  protected avisar(evento: EventoReserva): Promise<void> {
    return this.notificador.reservaConfirmada(evento);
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
