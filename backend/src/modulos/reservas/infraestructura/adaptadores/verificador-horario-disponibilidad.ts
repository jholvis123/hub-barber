import { fechaLocal } from "../../../../compartido/dominio/objetos-valor/zona-horaria.js";
import type { ConsultarDisponibilidad } from "../../../disponibilidad/aplicacion/casos-uso/consultar-disponibilidad.js";
import type { SolicitudHorario, VerificadorHorario } from "../../aplicacion/puertos/verificador-horario.js";

/**
 * Implementa el puerto de reservas usando el caso de uso del módulo disponibilidad:
 * así crear una reserva aplica exactamente las mismas reglas que se usan para mostrar los horarios.
 */
export class VerificadorHorarioDisponibilidad implements VerificadorHorario {
  constructor(private readonly consultarDisponibilidad: ConsultarDisponibilidad) {}

  async estaDisponible(s: SolicitudHorario): Promise<boolean> {
    const respuesta = await this.consultarDisponibilidad.ejecutar({
      barberiaId: s.barberiaId,
      barberoId: s.barberoId,
      servicioId: s.servicioId,
      fecha: fechaLocal(s.inicio, s.zonaHoraria),
    });
    const pedido = s.inicio.toISOString();
    return respuesta.horarios.some((h) => h.inicio === pedido && h.disponible);
  }
}
