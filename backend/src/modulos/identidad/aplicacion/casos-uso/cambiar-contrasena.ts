import type { Actor } from "../../../../compartido/aplicacion/dto/actor.js";
import type { RegistroAuditoria } from "../../../../compartido/aplicacion/puertos/registro-auditoria.js";
import { ErrorNoAutenticado, ErrorValidacion } from "../../../../compartido/dominio/errores/error-dominio.js";
import { validarContrasenaNueva } from "../../dominio/objetos-valor/politica-contrasena.js";
import type { HasheadorContrasenas } from "../puertos/hasheador-contrasenas.js";
import type { RepositorioAdministradores } from "../puertos/repositorio-administradores.js";
import type { RepositorioSesiones } from "../puertos/repositorio-sesiones.js";

/** Pide la contraseña actual y cierra las sesiones de los demás dispositivos. */
export class CambiarContrasena {
  constructor(
    private readonly deps: {
      administradores: RepositorioAdministradores;
      sesiones: RepositorioSesiones;
      hasheador: HasheadorContrasenas;
      auditoria: RegistroAuditoria;
    },
  ) {}

  async ejecutar(actor: Actor, sesionId: string, actual: string, nueva: string): Promise<{ sesionesCerradas: number }> {
    const { administradores, sesiones, hasheador, auditoria } = this.deps;
    const admin = await administradores.buscarPorId(actor.administradorId);
    if (!admin) throw new ErrorNoAutenticado("Inicia sesión para continuar");
    if (!(await hasheador.verificar(actual, admin.hashContrasena))) throw new ErrorValidacion("La contraseña actual no es correcta");
    if (actual === nueva) throw new ErrorValidacion("La nueva contraseña debe ser distinta");
    validarContrasenaNueva(nueva, admin.correo);

    await administradores.cambiarHash(admin.id, await hasheador.hashear(nueva));
    const sesionesCerradas = await sesiones.eliminarDeAdministrador(admin.id, sesionId);
    await auditoria.registrar(actor, { accion: "administrador.contrasena", entidad: "administrador", entidadId: admin.id, detalles: { sesionesCerradas } });
    return { sesionesCerradas };
  }
}
