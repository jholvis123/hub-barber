import type { GeneradorId } from "../../../compartido/contratos/generador-id.js";
import type { Reloj } from "../../../compartido/contratos/reloj.js";
import { ErrorConflicto, ErrorNoEncontrado } from "../../../compartido/reglas/error-dominio.js";
import { Dinero } from "../../../compartido/reglas/dinero.js";
import { RangoTiempo } from "../../../compartido/reglas/rango-tiempo.js";
import type { AsegurarCliente } from "../../clientes/casos/asegurar-cliente.js";
import { Reserva } from "../reglas/reserva.js";
import type { RepositorioReservas } from "../reglas/repositorio-reservas.js";
import type { NuevaReservaDto, ReservaDto } from "../contratos/reserva.dto.js";
import type { CatalogoReservas } from "../contratos/catalogo-reservas.js";
import type { NotificadorReservas } from "../contratos/notificador-reservas.js";
import type { VerificadorHorario } from "../contratos/verificador-horario.js";
import type { ObtenerReserva } from "./obtener-reserva.js";

export interface DependenciasCrearReserva {
  catalogo: CatalogoReservas;
  verificador: VerificadorHorario;
  asegurarCliente: AsegurarCliente;
  reservas: RepositorioReservas;
  obtenerReserva: ObtenerReserva;
  notificador: NotificadorReservas;
  reloj: Reloj;
  ids: GeneradorId;
}

/**
 * Crea una reserva PENDIENTE (luego el cliente la confirma por WhatsApp).
 *
 * 1. El servicio debe existir en la barbería -> precio y duración salen de aquí, nunca del cliente.
 * 2. El horario debe ser uno de los ofrecidos y estar libre.
 * 3. Se registra al cliente por su teléfono.
 * 4. Se guarda con protección contra dobles reservas simultáneas.
 * 5. Se avisa (en segundo plano) para enviar la tarjeta de confirmación por WhatsApp.
 */
export class CrearReserva {
  constructor(private readonly d: DependenciasCrearReserva) {}

  async ejecutar(datos: NuevaReservaDto): Promise<ReservaDto> {
    const { barberiaId, barberoId, servicioId, inicio } = datos;

    const servicio = await this.d.catalogo.obtenerServicio(barberiaId, servicioId);
    if (!servicio) throw new ErrorNoEncontrado("El servicio no existe en esta barbería");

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

    await this.d.reservas.guardarNuevaSiLibre(reserva);
    await this.d.notificador.reservaCreada({ barberiaId, reservaId: reserva.id });
    return this.d.obtenerReserva.ejecutar(barberiaId, reserva.id);
  }
}
