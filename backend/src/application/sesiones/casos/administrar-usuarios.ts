import { ErrorNoEncontrado, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import type { RolEquipo } from "../../../domain/sesiones/rol.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { FiltroUsuarios, RepositorioAdministradores, UsuarioEquipo } from "../puertos/repositorio-administradores.js";
import type { AdministrarAccesoBarbero } from "./administrar-acceso-barbero.js";
import type { CrearAdministrador } from "./crear-administrador.js";

export interface DatosNuevoUsuario {
  rol: RolEquipo;
  barberiaId: string;
  correo: string;
  contrasena: string;
  /** Dueño y cajero; el barbero usa el nombre de su ficha. */
  nombre?: string;
  /** Solo para el rol BARBERO: la ficha del barbero que recibe el acceso. */
  barberoId?: string;
}

/** Las cuentas de todas las barberías, vistas por el superadmin. */
export class AdministrarUsuarios {
  constructor(
    private readonly deps: {
      administradores: RepositorioAdministradores;
      crear: CrearAdministrador;
      accesoBarbero: Pick<AdministrarAccesoBarbero, "crear">;
      auditoria: RegistroAuditoria;
    },
  ) {}

  listar(filtro: FiltroUsuarios): Promise<UsuarioEquipo[]> {
    return this.deps.administradores.listarEquipo(filtro);
  }

  async crear(actor: Actor, datos: DatosNuevoUsuario): Promise<{ id: string }> {
    if (datos.rol === "BARBERO") {
      if (!datos.barberoId) throw new ErrorValidacion("Elige el barbero que recibirá el acceso");
      const acceso = await this.deps.accesoBarbero.crear(actor, datos.barberiaId, datos.barberoId, {
        correo: datos.correo, contrasena: datos.contrasena,
      });
      return { id: acceso.id };
    }
    const creado = await this.deps.crear.ejecutar(actor, {
      rol: datos.rol, barberiaId: datos.barberiaId, correo: datos.correo, contrasena: datos.contrasena, nombre: datos.nombre ?? "",
    });
    return { id: creado.id };
  }

  /** Borra la cuenta y cierra sus sesiones. La ficha del barbero, si tenía, no se toca. */
  async eliminar(actor: Actor, id: string): Promise<void> {
    const { administradores, auditoria } = this.deps;
    const cuenta = await administradores.buscarPorId(id);
    if (!cuenta || cuenta.rol === "SUPERADMIN" || !(await administradores.eliminarCuentaEquipo(id))) {
      throw new ErrorNoEncontrado("Esa cuenta no existe");
    }
    await auditoria.registrar(actor, {
      accion: "administrador.eliminar", entidad: "administrador", entidadId: id, barberiaId: cuenta.barberiaId,
      detalles: { correo: cuenta.correo, rol: cuenta.rol },
    });
  }

  /** Quitar el acceso cierra sus sesiones abiertas al momento. */
  async cambiarActivo(actor: Actor, id: string, activo: boolean): Promise<void> {
    const { administradores, auditoria } = this.deps;
    const cuenta = await administradores.buscarPorId(id);
    if (!cuenta || cuenta.rol === "SUPERADMIN") throw new ErrorNoEncontrado("Esa cuenta no existe");
    await administradores.cambiarActivoCerrandoSesiones(id, activo);
    await auditoria.registrar(actor, {
      accion: activo ? "administrador.activar" : "administrador.desactivar",
      entidad: "administrador",
      entidadId: id,
      barberiaId: cuenta.barberiaId,
      detalles: { correo: cuenta.correo, rol: cuenta.rol },
    });
  }
}
