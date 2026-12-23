import { type AlmacenArchivos, urlOpcional } from "../../compartido/puertos/almacen-archivos.js";
import { ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import { Dinero } from "../../../domain/compartido/dinero.js";
import { etiquetaHora, fechaLocal, minutoLocal } from "../../../domain/compartido/zona-horaria.js";
import type { ReservaDto } from "../dto/reserva.dto.js";
import type { ConsultasReserva } from "../puertos/consultas-reserva.js";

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
      adelanto: d.adelanto ? { montoCentavos: d.adelanto.montoCentavos, montoTexto: Dinero.deCentavos(d.adelanto.montoCentavos, d.moneda).formatear(),
        estado: d.adelanto.estado, venceEn: d.adelanto.venceEn.toISOString() } : null,
    };
  }
}
