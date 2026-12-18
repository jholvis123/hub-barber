import type { Actor } from "../../../compartido/contratos/actor.js";
import type { RegistroAuditoria } from "../../../compartido/contratos/registro-auditoria.js";
import type { RepositorioSesiones } from "../contratos/repositorio-sesiones.js";

export class CerrarSesion {
  constructor(
    private readonly sesiones: RepositorioSesiones,
    private readonly auditoria: RegistroAuditoria,
  ) {}

  /** todas = cerrar también en los demás dispositivos. */
  async ejecutar(actor: Actor, sesionId: string, todas = false): Promise<void> {
    if (todas) await this.sesiones.eliminarDeAdministrador(actor.administradorId);
    else await this.sesiones.eliminar(sesionId);
    await this.auditoria.registrar(actor, { accion: todas ? "sesion.cerrar-todas" : "sesion.cerrar", entidad: "administrador", entidadId: actor.administradorId });
  }
}
