import { ErrorConflicto, ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import { validarContrasenaNueva } from "../../../domain/sesiones/politica-contrasena.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { HasheadorContrasenas } from "../puertos/hasheador-contrasenas.js";
import type { RepositorioAccesosBarberos } from "../puertos/repositorio-accesos-barberos.js";
import type { CrearAdministrador } from "./crear-administrador.js";

type CambioAcceso = { activo: boolean } | { contrasena: string };

export class AdministrarAccesoBarbero {
  constructor(private readonly deps: {
    accesos: RepositorioAccesosBarberos;
    crearAdministrador: CrearAdministrador;
    hasheador: HasheadorContrasenas;
    auditoria: RegistroAuditoria;
  }) {}

  async consultar(barberiaId: string, barberoId: string) {
    return (await this.perfil(barberiaId, barberoId)).acceso;
  }

  async crear(actor: Actor, barberiaId: string, barberoId: string, datos: { correo: string; contrasena: string }) {
    const perfil = await this.perfil(barberiaId, barberoId);
    if (perfil.acceso) throw new ErrorConflicto("Este barbero ya tiene acceso al panel");
    const cuenta = await this.deps.crearAdministrador.ejecutar(actor, {
      ...datos, rol: "BARBERO", barberoId, nombre: perfil.nombre,
    });
    return { id: cuenta.id, correo: cuenta.correo, activo: true };
  }

  async actualizar(actor: Actor, barberiaId: string, barberoId: string, cambio: CambioAcceso) {
    const acceso = (await this.perfil(barberiaId, barberoId)).acceso;
    if (!acceso) throw new ErrorNoEncontrado("Este barbero todavía no tiene acceso al panel");
    if ("activo" in cambio && cambio.activo === acceso.activo) return acceso;

    const cambios = "contrasena" in cambio
      ? { hashContrasena: await this.hashNuevo(cambio.contrasena, acceso.correo) }
      : cambio;
    const actualizado = await this.deps.accesos.cambiarAccesoBarbero(acceso.id, cambios);
    await this.deps.auditoria.registrar(actor, {
      accion: "contrasena" in cambio ? "barbero.acceso.restablecer" : "barbero.acceso.cambiar-estado",
      entidad: "barbero", entidadId: barberoId, barberiaId, detalles: { activo: actualizado.activo },
    });
    return actualizado;
  }

  private async perfil(barberiaId: string, barberoId: string) {
    const perfil = await this.deps.accesos.buscarPerfilBarbero(barberiaId, barberoId);
    if (!perfil) throw new ErrorNoEncontrado("Ese barbero no existe en esta barbería");
    return perfil;
  }

  private hashNuevo(contrasena: string, correo: string) {
    validarContrasenaNueva(contrasena, correo);
    return this.deps.hasheador.hashear(contrasena);
  }
}
