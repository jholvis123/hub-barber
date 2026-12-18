import type { Actor } from "../../compartido/seguridad/actor.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import { ErrorConflicto, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { normalizarCorreo } from "../../../domain/sesiones/correo.js";
import { validarContrasenaNueva } from "../../../domain/sesiones/politica-contrasena.js";
import type { Rol } from "../../../domain/sesiones/rol.js";
import type { AdministradorAutenticado } from "../dto/administrador.dto.js";
import type { HasheadorContrasenas } from "../puertos/hasheador-contrasenas.js";
import type { RepositorioAdministradores } from "../puertos/repositorio-administradores.js";

export interface DatosNuevoAdministrador {
  correo: string;
  nombre: string;
  contrasena: string;
  rol: Rol;
  barberiaId?: string | null;
  barberoId?: string | null;
}

export class CrearAdministrador {
  constructor(
    private readonly deps: {
      administradores: RepositorioAdministradores;
      hasheador: HasheadorContrasenas;
      auditoria: RegistroAuditoria;
    },
  ) {}

  /** actor null = creado desde la terminal (primer administrador). */
  async ejecutar(actor: Actor | null, datos: DatosNuevoAdministrador): Promise<AdministradorAutenticado> {
    const { administradores, hasheador, auditoria } = this.deps;
    const correo = normalizarCorreo(datos.correo);
    const nombre = datos.nombre.trim();
    if (nombre.length < 2 || nombre.length > 80) throw new ErrorValidacion("El nombre debe tener entre 2 y 80 caracteres");
    const conBarberia = datos.rol === "DUENO" || datos.rol === "CAJERO";
    if (conBarberia && !datos.barberiaId) throw new ErrorValidacion("La cuenta debe pertenecer a una barbería");
    if (datos.rol === "BARBERO" && !datos.barberoId) throw new ErrorValidacion("La cuenta debe estar vinculada a un barbero");
    validarContrasenaNueva(datos.contrasena, correo);
    if (await administradores.buscarPorCorreo(correo)) throw new ErrorConflicto("Ya existe una cuenta con ese correo");

    const creado = await administradores.crear({
      correo,
      nombre,
      rol: datos.rol,
      barberiaId: conBarberia ? (datos.barberiaId ?? null) : null,
      ...(datos.rol === "BARBERO" ? { barberoId: datos.barberoId } : {}),
      hashContrasena: await hasheador.hashear(datos.contrasena),
    });
    await auditoria.registrar(actor, { accion: "administrador.crear", entidad: "administrador", entidadId: creado.id, barberiaId: creado.barberiaId, detalles: { correo, rol: datos.rol } });
    return creado;
  }
}
