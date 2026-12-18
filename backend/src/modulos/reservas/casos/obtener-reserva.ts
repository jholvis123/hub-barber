import { type AlmacenArchivos, urlOpcional } from "../../../compartido/contratos/almacen-archivos.js";
import { ErrorNoEncontrado } from "../../../compartido/reglas/error-dominio.js";
import { Dinero } from "../../../compartido/reglas/dinero.js";
import { etiquetaHora, fechaLocal, minutoLocal } from "../../../compartido/reglas/zona-horaria.js";
import type { ReservaDto } from "../contratos/reserva.dto.js";
import type { ConsultasReserva } from "../contratos/consultas-reserva.js";

export class ObtenerReserva {
  constructor(
    private readonly consultas: ConsultasReserva,
    private readonly archivos: AlmacenArchivos,
  ) {}

  async ejecutar(barberiaId: string, reservaId: string): Promise<ReservaDto> {
    const d = await this.consultas.obtenerDetalle(barberiaId, reservaId);
    if (!d) throw new ErrorNoEncontrado("La reserva no existe");

    return {
      id: d.id,
      estado: d.estado,
      fecha: fechaLocal(d.inicio, d.zonaHoraria),
      hora: etiquetaHora(minutoLocal(d.inicio, d.zonaHoraria)),
      inicio: d.inicio.toISOString(),
      fin: d.fin.toISOString(),
      precioCentavos: d.precioCentavos,
      precioTexto: Dinero.deCentavos(d.precioCentavos, d.moneda).formatear(),
      notas: d.notas,
      barbero: { id: d.barbero.id, nombre: d.barbero.nombre, fotoUrl: urlOpcional(this.archivos, d.barbero.fotoRetrato) },
      servicio: d.servicio,
      cliente: d.cliente,
    };
  }
}
