import type { BaseDatos } from "../../../../compartido/infraestructura/base-datos/prisma.js";
import type { AdministradorAutenticado } from "../../aplicacion/dto/administrador.dto.js";
import type {
  AdministradorGuardado,
  NuevoAdministrador,
  RepositorioAdministradores,
} from "../../aplicacion/puertos/repositorio-administradores.js";

const CAMPOS = { id: true, correo: true, nombre: true, rol: true, barberiaId: true, activo: true, hashContrasena: true } as const;

export class RepositorioAdministradoresPrisma implements RepositorioAdministradores {
  constructor(private readonly db: BaseDatos) {}

  buscarPorCorreo(correo: string): Promise<AdministradorGuardado | null> {
    return this.db.administrador.findUnique({ where: { correo }, select: CAMPOS });
  }

  buscarPorId(id: string): Promise<AdministradorGuardado | null> {
    return this.db.administrador.findUnique({ where: { id }, select: CAMPOS });
  }

  async crear(datos: NuevoAdministrador): Promise<AdministradorAutenticado> {
    const { hashContrasena: _h, activo: _a, ...admin } = await this.db.administrador.create({ data: datos, select: CAMPOS });
    return admin;
  }

  async cambiarHash(id: string, hashContrasena: string): Promise<void> {
    await this.db.administrador.update({ where: { id }, data: { hashContrasena } });
  }

  async registrarIngreso(id: string, momento: Date): Promise<void> {
    await this.db.administrador.update({ where: { id }, data: { ultimoIngresoEn: momento } });
  }
}
