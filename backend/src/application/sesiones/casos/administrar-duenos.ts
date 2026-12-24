import type { Actor } from "../../compartido/seguridad/actor.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import { ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import type { DuenoResumen, RepositorioAdministradores } from "../puertos/repositorio-administradores.js";
import type { RepositorioSesiones } from "../puertos/repositorio-sesiones.js";
import type { CrearAdministrador } from "./crear-administrador.js";

export interface DatosNuevoDueno {
  correo: string;
  nombre: string;
  contrasena: string;
}

/** Cuentas de dueño de una barbería (las gestiona el superadmin). */
export class AdministrarDuenos {
  constructor(
    private readonly deps: {
      administradores: RepositorioAdministradores;
      sesiones: RepositorioSesiones;
      crear: CrearAdministrador;
      auditoria: RegistroAuditoria;
    },
  ) {}

  listar(barberiaId: string): Promise<DuenoResumen[]> {
    return this.deps.administradores.listarDuenos(barberiaId);
  }

  async crear(actor: Actor, barberiaId: string, datos: DatosNuevoDueno): Promise<DuenoResumen> {
    const creado = await this.deps.crear.ejecutar(actor, { ...datos, rol: "DUENO", barberiaId });
    return { id: creado.id, correo: creado.correo, nombre: creado.nombre, activo: true, ultimoIngresoEn: null };
  }

  /** Borra la cuenta del dueño y cierra sus sesiones. */
  async eliminar(actor: Actor, barberiaId: string, duenoId: string): Promise<void> {
    const { administradores, auditoria } = this.deps;
    const dueno = await administradores.buscarPorId(duenoId);
    if (!dueno || dueno.rol !== "DUENO" || dueno.barberiaId !== barberiaId) throw new ErrorNoEncontrado("Ese dueño no existe");
    await administradores.eliminarCuentaEquipo(duenoId);
    await auditoria.registrar(actor, {
      accion: "administrador.eliminar", entidad: "administrador", entidadId: duenoId, barberiaId, detalles: { correo: dueno.correo },
    });
  }

  /** Desactivar también cierra sus sesiones abiertas. */
  async cambiarActivo(actor: Actor, barberiaId: string, duenoId: string, activo: boolean): Promise<void> {
    const { administradores, sesiones, auditoria } = this.deps;
    const dueno = await administradores.buscarPorId(duenoId);
    if (!dueno || dueno.rol !== "DUENO" || dueno.barberiaId !== barberiaId) throw new ErrorNoEncontrado("Ese dueño no existe");
    await administradores.cambiarActivo(duenoId, activo);
    if (!activo) await sesiones.eliminarDeAdministrador(duenoId);
    await auditoria.registrar(actor, {
      accion: activo ? "administrador.activar" : "administrador.desactivar",
      entidad: "administrador",
      entidadId: duenoId,
      barberiaId,
      detalles: { correo: dueno.correo },
    });
  }
}
