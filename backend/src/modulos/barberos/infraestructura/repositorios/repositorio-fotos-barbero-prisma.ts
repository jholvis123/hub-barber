import type { BaseDatos } from "../../../../compartido/infraestructura/base-datos/prisma.js";
import type { FotosBarbero, RepositorioFotosBarbero } from "../../aplicacion/puertos/repositorio-fotos-barbero.js";
import type { TipoFoto } from "../../dominio/objetos-valor/tipo-foto.js";

const COLUMNA: Record<TipoFoto, "fotoRetrato" | "fotoCuerpo"> = { retrato: "fotoRetrato", cuerpo: "fotoCuerpo" };

export class RepositorioFotosBarberoPrisma implements RepositorioFotosBarbero {
  constructor(private readonly db: BaseDatos) {}

  async obtener(barberiaId: string, barberoId: string): Promise<FotosBarbero | null> {
    const fila = await this.db.barbero.findFirst({
      where: { id: barberoId, barberiaId },
      select: { fotoRetrato: true, fotoCuerpo: true },
    });
    return fila ? { retrato: fila.fotoRetrato, cuerpo: fila.fotoCuerpo } : null;
  }

  async guardar(barberoId: string, tipo: TipoFoto, clave: string | null): Promise<void> {
    await this.db.barbero.update({ where: { id: barberoId }, data: { [COLUMNA[tipo]]: clave } });
  }
}
