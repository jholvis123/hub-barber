import type { DatosInvitacion, FirmadorEnlaces } from "../../../../compartido/aplicacion/puertos/firmador-enlaces.js";
import { ErrorNoAutorizado } from "../../../../compartido/dominio/errores/error-dominio.js";

/**
 * Lee el enlace que el bot de WhatsApp envió al cliente. El teléfono que trae está verificado
 * (lo dio WhatsApp), así que reemplaza a cualquier teléfono escrito a mano en el formulario.
 */
export class LeerInvitacion {
  constructor(private readonly firmador: FirmadorEnlaces) {}

  async ejecutar(token: string, barberiaId: string): Promise<DatosInvitacion> {
    const datos = await this.firmador.leerInvitacion(token);
    if (!datos || datos.barberiaId !== barberiaId) {
      throw new ErrorNoAutorizado("El enlace venció. Escríbenos de nuevo por WhatsApp para recibir otro.");
    }
    return datos;
  }
}
