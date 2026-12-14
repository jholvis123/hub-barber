import type { Reloj } from "../../../../compartido/aplicacion/puertos/reloj.js";
import { ErrorNoEncontrado } from "../../../../compartido/dominio/errores/error-dominio.js";
import type { Reserva } from "../../dominio/entidades/reserva.js";
import type { RepositorioReservas } from "../../dominio/repositorios/repositorio-reservas.js";
import type { ReservaDto } from "../dto/reserva.dto.js";
import type { ObtenerReserva } from "./obtener-reserva.js";

/** Base común: cargar la reserva, aplicar una acción del dominio, guardar y devolver el detalle. */
abstract class CambiarEstadoReserva {
  constructor(
    private readonly reservas: RepositorioReservas,
    private readonly obtenerReserva: ObtenerReserva,
    protected readonly reloj: Reloj,
  ) {}

  protected abstract aplicar(reserva: Reserva): void;

  async ejecutar(barberiaId: string, reservaId: string): Promise<ReservaDto> {
    const reserva = await this.reservas.buscarPorId(barberiaId, reservaId);
    if (!reserva) throw new ErrorNoEncontrado("La reserva no existe");
    this.aplicar(reserva);
    await this.reservas.actualizar(reserva);
    return this.obtenerReserva.ejecutar(barberiaId, reservaId);
  }
}

export class ConfirmarReserva extends CambiarEstadoReserva {
  protected aplicar(reserva: Reserva): void {
    reserva.confirmar(this.reloj.ahora());
  }
}

export class CancelarReserva extends CambiarEstadoReserva {
  protected aplicar(reserva: Reserva): void {
    reserva.cancelar(this.reloj.ahora());
  }
}
