import { ErrorConflicto, ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import { RangoTiempo } from "../../../domain/compartido/rango-tiempo.js";
import type { RepositorioReservas } from "../../../domain/reservas/repositorio-reservas.js";
import type { Reserva } from "../../../domain/reservas/reserva.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { CatalogoReservas } from "../puertos/catalogo-reservas.js";
import type { VerificadorHorario } from "../puertos/verificador-horario.js";
import type { ObtenerContactoReserva } from "./obtener-contacto-reserva.js";

export class ReprogramarReservaCliente {
  constructor(private readonly d: {
    reservas: Pick<RepositorioReservas, "buscarPorId"> & { guardarReprogramacion(reserva: Reserva, inicioAnterior: Date): Promise<void> };
    contacto: ObtenerContactoReserva;
    catalogo: CatalogoReservas;
    verificador: VerificadorHorario;
    reloj: Reloj;
  }) {}

  async ejecutar(datos: { barberiaId: string; reservaId: string; telefono: string; inicioAnterior: Date; inicio: Date }) {
    const { barberiaId, reservaId, telefono, inicioAnterior, inicio } = datos;
    const reserva = await this.d.reservas.buscarPorId(barberiaId, reservaId);
    if (!reserva || (await this.d.contacto.ejecutar(barberiaId, reservaId)).telefono !== telefono) {
      throw new ErrorNoEncontrado("No encontramos la cita.");
    }
    if (+reserva.horario.inicio !== +inicioAnterior) throw new ErrorConflicto("La cita cambió.");
    const { servicioId, barberoId } = reserva;
    const servicio = await this.d.catalogo.obtenerServicio(barberiaId, servicioId);
    if (!servicio || servicio.duracionMin !== reserva.horario.duracionMin) throw new ErrorConflicto("La duración del servicio cambió. Contacta con la barbería.");
    if (!await this.d.verificador.estaDisponible({ barberiaId, servicioId, barberoId, zonaHoraria: servicio.zonaHoraria, inicio })) {
      throw new ErrorConflicto("Ese horario ya no está libre.");
    }
    reserva.reprogramar(RangoTiempo.desdeDuracion(inicio, servicio.duracionMin), this.d.reloj.ahora());
    await this.d.reservas.guardarReprogramacion(reserva, inicioAnterior);
  }
}
