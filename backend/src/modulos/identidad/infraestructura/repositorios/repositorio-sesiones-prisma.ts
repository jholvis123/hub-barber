import type { BaseDatos } from "../../../../compartido/infraestructura/base-datos/prisma.js";
import type { NuevaSesion, RepositorioSesiones, SesionGuardada } from "../../aplicacion/puertos/repositorio-sesiones.js";

export class RepositorioSesionesPrisma implements RepositorioSesiones {
  constructor(private readonly db: BaseDatos) {}

  async crear(datos: NuevaSesion): Promise<string> {
    // De paso se limpian las vencidas de este administrador.
    await this.db.sesionAdministrador.deleteMany({ where: { administradorId: datos.administradorId, expiraEn: { lte: new Date() } } });
    return (await this.db.sesionAdministrador.create({ data: datos, select: { id: true } })).id;
  }

  buscarPorHash(hashToken: string): Promise<SesionGuardada | null> {
    return this.db.sesionAdministrador.findUnique({
      where: { hashToken },
      select: { id: true, administradorId: true, expiraEn: true, caducaEn: true, ultimoUsoEn: true },
    });
  }

  async renovar(id: string, expiraEn: Date, usoEn: Date): Promise<void> {
    await this.db.sesionAdministrador.updateMany({ where: { id }, data: { expiraEn, ultimoUsoEn: usoEn } });
  }

  async eliminar(id: string): Promise<void> {
    await this.db.sesionAdministrador.deleteMany({ where: { id } });
  }

  async eliminarDeAdministrador(administradorId: string, exceptoId?: string): Promise<number> {
    const r = await this.db.sesionAdministrador.deleteMany({
      where: { administradorId, ...(exceptoId ? { id: { not: exceptoId } } : {}) },
    });
    return r.count;
  }
}
