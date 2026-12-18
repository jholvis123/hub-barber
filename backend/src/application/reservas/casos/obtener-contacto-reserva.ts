import { ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import type { ConsultasReserva, ContactoReservaLeido } from "../puertos/consultas-reserva.js";

/** Teléfono y nombre del cliente de una reserva, para enviarle avisos. */
export class ObtenerContactoReserva {
  constructor(private readonly consultas: ConsultasReserva) {}

  async ejecutar(barberiaId: string, reservaId: string): Promise<ContactoReservaLeido> {
    const contacto = await this.consultas.obtenerContacto(barberiaId, reservaId);
    if (!contacto) throw new ErrorNoEncontrado("La reserva no existe");
    return contacto;
  }
}
