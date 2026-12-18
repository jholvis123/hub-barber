import type { FirmadorEnlaces } from "../../../compartido/contratos/firmador-enlaces.js";
import { ErrorNoAutorizado } from "../../../compartido/reglas/error-dominio.js";

/** Permiso por enlace firmado para gestionar una reserva. */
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
