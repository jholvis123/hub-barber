import type { BaseDatos } from "../prisma.js";
import { traducirUnicos } from "../errores-prisma.js";
import type { AccesoBarbero, PerfilAccesoBarbero, RepositorioAccesosBarberos } from "../../../application/sesiones/puertos/repositorio-accesos-barberos.js";
import type { AdministradorAutenticado } from "../../../application/sesiones/dto/administrador.dto.js";
import type {
  AdministradorGuardado,
  DuenoResumen,
  NuevoAdministrador,
  RepositorioAdministradores,
} from "../../../application/sesiones/puertos/repositorio-administradores.js";

const CAMPOS_ACCESO = { id: true, correo: true, activo: true } as const;
const CAMPOS = {
  ...CAMPOS_ACCESO, nombre: true, rol: true, barberiaId: true, barberoId: true, hashContrasena: true, versionAcceso: true,
  barbero: { select: { barberiaId: true, activo: true } },
} as const;

export class RepositorioAdministradoresPrisma implements RepositorioAdministradores, RepositorioAccesosBarberos {
  constructor(private readonly db: BaseDatos) {}

  async buscarPorCorreo(correo: string): Promise<AdministradorGuardado | null> {
    const fila = await this.db.administrador.findUnique({ where: { correo }, select: CAMPOS });
    return fila && aGuardado(fila);
  }

  async buscarPorId(id: string): Promise<AdministradorGuardado | null> {
    const fila = await this.db.administrador.findUnique({ where: { id }, select: CAMPOS });
    return fila && aGuardado(fila);
  }

  async crear(datos: NuevoAdministrador): Promise<AdministradorAutenticado> {
    const fila = await traducirUnicos(
      { correo: "Ya existe una cuenta con ese correo", barbero_id: "Este barbero ya tiene acceso al panel" },
      () => this.db.administrador.create({ data: datos, select: CAMPOS }),
    );
    const { hashContrasena: _h, activo: _a, versionAcceso: _v, ...admin } = aGuardado(fila);
    return admin;
  }

  async buscarPerfilBarbero(barberiaId: string, barberoId: string): Promise<PerfilAccesoBarbero | null> {
    const fila = await this.db.barbero.findUnique({
      where: { id: barberoId, barberiaId },
      select: { nombre: true, accesoPanel: { select: CAMPOS_ACCESO } },
    });
    return fila && { nombre: fila.nombre, acceso: fila.accesoPanel };
  }

  cambiarAccesoBarbero(id: string, cambios: { activo?: boolean; hashContrasena?: string }): Promise<AccesoBarbero> {
    return this.db.administrador.update({
      where: { id, rol: "BARBERO" },
      data: { ...cambios, versionAcceso: { increment: 1 }, sesiones: { deleteMany: {} } },
      select: CAMPOS_ACCESO,
    });
  }

  async cambiarHash(id: string, hashContrasena: string): Promise<void> {
    await this.db.administrador.update({ where: { id }, data: { hashContrasena } });
  }

  async registrarIngreso(id: string, momento: Date): Promise<void> {
    await this.db.administrador.update({ where: { id }, data: { ultimoIngresoEn: momento } });
  }

  listarDuenos(barberiaId: string): Promise<DuenoResumen[]> {
    return this.db.administrador.findMany({
      where: { rol: "DUENO", barberiaId },
      select: { id: true, correo: true, nombre: true, activo: true, ultimoIngresoEn: true },
      orderBy: { creadoEn: "asc" },
    });
  }

  async cambiarActivo(id: string, activo: boolean): Promise<void> {
    await this.db.administrador.update({ where: { id }, data: { activo } });
  }
}

function aGuardado({ barbero, barberoId, ...admin }: AdministradorGuardado & {
  barbero: { barberiaId: string; activo: boolean } | null;
}): AdministradorGuardado {
  if (admin.rol !== "BARBERO") return admin;
  return { ...admin, barberoId, barberiaId: barbero?.barberiaId ?? null, activo: admin.activo && barbero?.activo === true };
}
