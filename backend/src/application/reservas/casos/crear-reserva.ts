import type { GeneradorId } from "../../compartido/puertos/generador-id.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import { ErrorConflicto, ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import { Dinero } from "../../../domain/compartido/dinero.js";
import { RangoTiempo } from "../../../domain/compartido/rango-tiempo.js";
import type { AsegurarCliente } from "../../clientes/casos/asegurar-cliente.js";
import { Reserva } from "../../../domain/reservas/reserva.js";
import type { RepositorioReservas } from "../../../domain/reservas/repositorio-reservas.js";
import type { NuevaReservaDto, ReservaDto } from "../dto/reserva.dto.js";
import type { CatalogoReservas } from "../puertos/catalogo-reservas.js";
import type { NotificadorReservas } from "../puertos/notificador-reservas.js";
import type { VerificadorHorario } from "../puertos/verificador-horario.js";
import type { ObtenerReserva } from "./obtener-reserva.js";

/** Adelanto con QR: si la barbería lo cobra, la cita nace pendiente y se confirma al verificar el pago. */
export interface PoliticaAdelanto {
  exige(barberiaId: string): Promise<boolean>;
  abrir(r: { barberiaId: string; reservaId: string; precioCentavos: number; moneda: string }): Promise<unknown>;
}

export interface DependenciasCrearReserva {
  catalogo: CatalogoReservas;
  verificador: VerificadorHorario;
  asegurarCliente: AsegurarCliente;
  reservas: RepositorioReservas;
  obtenerReserva: ObtenerReserva;
  notificador: NotificadorReservas;
  reloj: Reloj;
  ids: GeneradorId;
  adelanto?: PoliticaAdelanto;
}

export class CotizacionReservaCambio extends ErrorConflicto {
  constructor() { super("El precio o la duración del servicio cambió."); }
}

/** Crea una reserva PENDIENTE (luego el cliente la confirma por WhatsApp, o el admin al verificar su adelanto). */
export class CrearReserva {
  constructor(private readonly d: DependenciasCrearReserva) {}

  async ejecutar(datos: NuevaReservaDto): Promise<ReservaDto> {
    const { barberiaId, barberoId, servicioId, inicio } = datos;

    const servicio = await this.d.catalogo.obtenerServicio(barberiaId, servicioId);
    if (!servicio) throw new ErrorNoEncontrado("El servicio no existe en esta barbería");
    const { cotizacion } = datos;
    if (cotizacion && (cotizacion.precioCentavos !== servicio.precioCentavos || cotizacion.duracionMin !== servicio.duracionMin ||
      cotizacion.moneda !== servicio.moneda)) throw new CotizacionReservaCambio();

    const libre = await this.d.verificador.estaDisponible({
      barberiaId,
      barberoId,
      servicioId,
      inicio,
      zonaHoraria: servicio.zonaHoraria,
    });
    if (!libre) throw new ErrorConflicto("Ese horario ya no está disponible. Elige otro, por favor.");

    const clienteId = await this.d.asegurarCliente.ejecutar({ barberiaId, ...datos.cliente });

    const reserva = Reserva.crear(
      {
        id: this.d.ids.nuevo(),
        barberiaId,
        barberoId,
        clienteId,
        servicioId,
        horario: RangoTiempo.desdeDuracion(inicio, servicio.duracionMin),
        precio: Dinero.deCentavos(servicio.precioCentavos, servicio.moneda),
        notas: datos.notas ?? null,
      },
      this.d.reloj.ahora(),
    );
    // Con adelanto, ni el «sí» del chat la confirma: la confirma el admin al ver el pago.
    const conAdelanto = await this.d.adelanto?.exige(barberiaId) ?? false;
    if (datos.confirmada && !conAdelanto) reserva.confirmar(this.d.reloj.ahora());

    await this.d.reservas.guardarNuevaSiLibre(reserva);
    if (conAdelanto) {
      await this.d.adelanto!.abrir({ barberiaId, reservaId: reserva.id, precioCentavos: servicio.precioCentavos, moneda: servicio.moneda });
    }
    await this.d.notificador.reservaCreada({ barberiaId, reservaId: reserva.id });
    return this.d.obtenerReserva.ejecutar(barberiaId, reserva.id);
  }
}
