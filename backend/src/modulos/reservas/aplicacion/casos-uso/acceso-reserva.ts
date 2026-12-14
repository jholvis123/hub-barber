import type { FirmadorEnlaces } from "../../../../compartido/aplicacion/puertos/firmador-enlaces.js";
import { ErrorNoAutorizado } from "../../../../compartido/dominio/errores/error-dominio.js";

/**
 * Permiso para gestionar una reserva desde la web sin cuenta: un enlace firmado que solo
 * recibe quien la creó. Sin él, nadie puede confirmar ni cancelar reservas ajenas adivinando ids.
 */
export class AccesoReserva {
  constructor(private readonly firmador: FirmadorEnlaces) {}

  emitir(barberiaId: string, reservaId: string): Promise<string> {
    return this.firmador.firmarGestion({ barberiaId, reservaId });
  }

  async verificar(token: string, barberiaId: string, reservaId: string): Promise<void> {
    const datos = await this.firmador.leerGestion(token);
    if (!datos || datos.barberiaId !== barberiaId || datos.reservaId !== reservaId) {
      throw new ErrorNoAutorizado("El enlace no es válido para esta reserva");
    }
  }
}
