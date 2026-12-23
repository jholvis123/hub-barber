import { ErrorConflicto, ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import { RangoTiempo } from "../../../domain/compartido/rango-tiempo.js";
import type { RepositorioReservas } from "../../../domain/reservas/repositorio-reservas.js";
import type { Reserva } from "../../../domain/reservas/reserva.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { CatalogoReservas } from "../puertos/catalogo-reservas.js";
import type { VerificadorHorario } from "../puertos/verificador-horario.js";

export interface DatosReasignacion {
  barberiaId: string;
  reservaId: string;
  /** Cómo estaba la cita cuando se le ofreció el cambio al cliente: si cambió, no se toca. */
  anterior: { barberoId: string; inicio: Date };
  barberoId: string;
  inicio: Date;
  /** Quién lo pidió, para la bitácora. */
  origen: "whatsapp-cliente";
}

/**
 * Pasa una cita a otro barbero, a la misma hora o a otra: el cliente aceptó la propuesta cuando su barbero no puede.
 * Comprueba que la cita no cambió, que el nuevo barbero hace el servicio y está libre, y lo deja en la bitácora.
 */
export class ReasignarReserva {
  constructor(private readonly d: {
    reservas: Pick<RepositorioReservas, "buscarPorId"> & {
      guardarReasignacion(reserva: Reserva, anterior: { barberoId: string; inicio: Date }): Promise<void>;
    };
    catalogo: CatalogoReservas;
    verificador: VerificadorHorario;
    auditoria: RegistroAuditoria;
    reloj: Reloj;
  }) {}

  async ejecutar(datos: DatosReasignacion): Promise<void> {
    const { barberiaId, reservaId, anterior, barberoId, inicio } = datos;
    const reserva = await this.d.reservas.buscarPorId(barberiaId, reservaId);
    if (!reserva) throw new ErrorNoEncontrado("No encontramos la cita.");
    if (reserva.barberoId !== anterior.barberoId || +reserva.horario.inicio !== +anterior.inicio) throw new ErrorConflicto("La cita cambió.");
    const servicio = await this.d.catalogo.obtenerServicio(barberiaId, reserva.servicioId);
    if (!servicio || servicio.duracionMin !== reserva.horario.duracionMin) {
      throw new ErrorConflicto("La duración del servicio cambió. Contacta con la barbería.");
    }
    // El verificador solo ofrece horarios de barberos que hacen el servicio y están libres.
    if (!await this.d.verificador.estaDisponible({ barberiaId, servicioId: reserva.servicioId, barberoId, zonaHoraria: servicio.zonaHoraria, inicio })) {
      throw new ErrorConflicto("Ese horario ya no está libre.");
    }
    reserva.reasignar(barberoId, RangoTiempo.desdeDuracion(inicio, servicio.duracionMin), this.d.reloj.ahora());
    await this.d.reservas.guardarReasignacion(reserva, anterior);
    await this.d.auditoria.registrar(null, {
      accion: "reserva.reasignar", entidad: "reserva", entidadId: reservaId, barberiaId,
      detalles: { origen: datos.origen, barberoAnterior: anterior.barberoId, barberoNuevo: barberoId,
        inicioAnterior: anterior.inicio.toISOString(), inicioNuevo: inicio.toISOString() },
    });
  }
}
