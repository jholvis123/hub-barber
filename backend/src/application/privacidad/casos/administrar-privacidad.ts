import { ErrorConflicto, ErrorNoAutorizado, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import { comprobarCambioPrivacidad } from "../../../domain/privacidad/estados.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { GestionPrivacidad, SolicitudesPrivacidad } from "../puertos/solicitudes-privacidad.js";

export class AdministrarPrivacidad {
  constructor(private readonly repo: SolicitudesPrivacidad, private readonly reloj: Reloj) {}

  listar(actor: Actor, filtro: Parameters<SolicitudesPrivacidad["listar"]>[0]) {
    requerirSuperadmin(actor);
    return this.repo.listar(filtro);
  }

  detalle(actor: Actor, id: string) {
    requerirSuperadmin(actor);
    return this.repo.detalle(id);
  }

  async gestionar(actor: Actor, id: string, cambios: GestionPrivacidad) {
    requerirSuperadmin(actor);
    const actual = await this.repo.estadoGestion(id);
    if (cambios.version !== actual.version) throw new ErrorConflicto("La solicitud cambió. Recarga y vuelve a intentar.");
    if (cambios.estado) comprobarCambioPrivacidad(actual.estado, cambios.estado, !!cambios.verificacion);
    if (cambios.respuesta && !actual.verificada && !cambios.verificacion) {
      throw new ErrorReglaNegocio("Verifica la identidad antes de publicar una respuesta.");
    }
    if (cambios.estado === "resuelta" && !cambios.respuesta) throw new ErrorReglaNegocio("Escribe una respuesta para cerrar la solicitud.");
    return this.repo.gestionar(actor, id, cambios);
  }

  preparar(actor: Actor, id: string, version: number) {
    requerirSuperadmin(actor);
    return this.repo.preparar(actor, id, version, this.reloj.ahora());
  }
}

function requerirSuperadmin(actor: Actor) {
  if (actor.rol !== "SUPERADMIN") throw new ErrorNoAutorizado("No tienes permiso para gestionar solicitudes de privacidad.");
}
