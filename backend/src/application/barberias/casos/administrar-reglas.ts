import { ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import {
  type AccionEquipo,
  exigirPermiso,
  leerReglas,
  type ReglasBarberia,
  validarReglas,
} from "../../../domain/barberias/reglas-barberia.js";
import type { Rol } from "../../../domain/sesiones/rol.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { RepositorioReglasBarberia } from "../puertos/repositorio-reglas-barberia.js";

/** Reglas de pagos, permisos y sellos de una barbería. Solo el superadmin las cambia. */
export class AdministrarReglas {
  constructor(private readonly deps: { repositorio: RepositorioReglasBarberia; auditoria: RegistroAuditoria }) {}

  async obtener(barberiaId: string): Promise<ReglasBarberia> {
    const guardado = await this.deps.repositorio.leer(barberiaId);
    if (guardado === undefined) throw new ErrorNoEncontrado("La barbería no existe");
    return leerReglas(guardado);
  }

  async guardar(actor: Actor, barberiaId: string, nuevas: ReglasBarberia): Promise<ReglasBarberia> {
    await this.obtener(barberiaId);
    const reglas = validarReglas(nuevas);
    await this.deps.repositorio.guardar(barberiaId, reglas);
    await this.deps.auditoria.registrar(actor, {
      accion: "barberia.reglas", entidad: "barberia", entidadId: barberiaId, barberiaId, detalles: {},
    });
    return reglas;
  }

  /** Lanza ErrorNoAutorizado si el rol no tiene ese permiso en la barbería. */
  async exigir(barberiaId: string, rol: Rol, accion: AccionEquipo): Promise<void> {
    if (rol === "SUPERADMIN") return;
    exigirPermiso(await this.obtener(barberiaId), rol, accion);
  }
}
