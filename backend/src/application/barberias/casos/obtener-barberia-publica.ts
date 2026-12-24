import { enlacesRedes } from "../../../domain/guion-bot/ficha-bot.js";
import { ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import { type AlmacenArchivos, urlOpcional } from "../../compartido/puertos/almacen-archivos.js";
import { Dinero } from "../../../domain/compartido/dinero.js";
import { aMediaDto } from "../../servicios/dto/media-servicio.dto.js";
import type { BarberiaPublicaDto } from "../dto/barberia-publica.dto.js";
import type { ConsultasBarberia } from "../puertos/consultas-barberia.js";

/** Datos que la web de reserva necesita para pintar una barbería: tema, barberos y servicios. */
export class ObtenerBarberiaPublica {
  constructor(
    private readonly consultas: ConsultasBarberia,
    private readonly archivos: AlmacenArchivos,
  ) {}

  async ejecutar(slug: string): Promise<BarberiaPublicaDto> {
    const barberia = await this.consultas.buscarPublicaPorSlug(slug);
    if (!barberia) throw new ErrorNoEncontrado(`No existe la barbería "${slug}"`);

    return {
      id: barberia.id,
      slug: barberia.slug,
      nombre: barberia.nombre,
      direccion: barberia.direccion,
      referencias: barberia.referencias,
      ubicacion: barberia.ubicacion,
      fotoEntradaUrl: urlOpcional(this.archivos, barberia.fotoEntrada),
      whatsappNumero: barberia.whatsappNumero,
      zonaHoraria: barberia.zonaHoraria,
      moneda: barberia.moneda,
      tema: { id: barberia.temaId, marca: barberia.marca },
      pasosReserva: barberia.pasosReserva,
      redes: enlacesRedes(barberia.redes),
      estiloServicios: barberia.estiloServicios,
      estiloBarberos: barberia.estiloBarberos,
      barberos: barberia.barberos.map(({ fotoRetrato, fotoCuerpo, trabajos, ...b }) => ({
        ...b,
        fotoUrl: urlOpcional(this.archivos, fotoRetrato),
        fotoCuerpoUrl: urlOpcional(this.archivos, fotoCuerpo),
        trabajos: trabajos.map((t) => ({ id: t.id, url: this.archivos.urlPublica(t.imagen), titulo: t.titulo })),
      })),
      servicios: barberia.servicios.map((s) => ({
        ...s,
        precioTexto: Dinero.deCentavos(s.precioCentavos, barberia.moneda).formatear(),
        media: aMediaDto(s.media, this.archivos),
      })),
    };
  }
}
