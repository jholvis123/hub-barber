import { ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import type { CancelarReserva, ConfirmarReserva } from "../../../application/reservas/casos/cambiar-estado-reserva.js";
import type { ObtenerContactoReserva } from "../../../application/reservas/casos/obtener-contacto-reserva.js";
import type { ObtenerReserva } from "../../../application/reservas/casos/obtener-reserva.js";
import type { ReservaParaAviso, ReservasCliente } from "../../../application/bot-whatsapp/puertos/reservas-cliente.js";

/** Conecta la mensajería con el módulo de reservas, solo a través de sus casos de uso. */
export class ReservasClienteAdaptador implements ReservasCliente {
  constructor(
    private readonly casos: {
      obtener: ObtenerReserva;
      obtenerContacto: ObtenerContactoReserva;
      confirmar: ConfirmarReserva;
      cancelar: CancelarReserva;
    },
  ) {}

  async obtener(barberiaId: string, reservaId: string): Promise<ReservaParaAviso | null> {
    try {
      const [reserva, contacto] = await Promise.all([
        this.casos.obtener.ejecutar(barberiaId, reservaId),
        this.casos.obtenerContacto.ejecutar(barberiaId, reservaId),
      ]);
      return {
        id: reserva.id,
        estado: reserva.estado,
        inicio: new Date(reserva.inicio),
        telefono: contacto.telefono,
        nombreCliente: contacto.nombre,
        servicio: reserva.servicio.nombre,
        servicioId: reserva.servicio.id,
        barberoId: reserva.barbero.id,
        barbero: reserva.barbero.nombre,
        precioTexto: reserva.precioTexto,
        duracionMin: Math.round((Date.parse(reserva.fin) - Date.parse(reserva.inicio)) / 60_000),
        adelanto: reserva.adelanto ? { estado: reserva.adelanto.estado, montoTexto: reserva.adelanto.montoTexto } : null,
      };
    } catch (error) {
      if (error instanceof ErrorNoEncontrado) return null;
      throw error;
    }
  }

  async confirmar(barberiaId: string, reservaId: string): Promise<void> {
    await this.casos.confirmar.ejecutar(barberiaId, reservaId);
  }

  async cancelar(barberiaId: string, reservaId: string): Promise<void> {
    await this.casos.cancelar.ejecutar(barberiaId, reservaId);
  }
}
