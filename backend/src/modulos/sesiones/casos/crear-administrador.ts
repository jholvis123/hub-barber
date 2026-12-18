import type { Actor } from "../../../compartido/contratos/actor.js";
import type { RegistroAuditoria } from "../../../compartido/contratos/registro-auditoria.js";
import { ErrorConflicto, ErrorValidacion } from "../../../compartido/reglas/error-dominio.js";
import { normalizarCorreo } from "../reglas/correo.js";
import { validarContrasenaNueva } from "../reglas/politica-contrasena.js";
import type { Rol } from "../reglas/rol.js";
import type { AdministradorAutenticado } from "../contratos/administrador.dto.js";
import type { HasheadorContrasenas } from "../contratos/hasheador-contrasenas.js";
import type { RepositorioAdministradores } from "../contratos/repositorio-administradores.js";

export interface DatosNuevoAdministrador {
  correo: string;
  nombre: string;
  contrasena: string;
  rol: Rol;
  barberiaId?: string | null;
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
    if (datos.rol === "DUENO" && !datos.barberiaId) throw new ErrorValidacion("Un dueño debe tener una barbería");
    validarContrasenaNueva(datos.contrasena, correo);
    if (await administradores.buscarPorCorreo(correo)) throw new ErrorConflicto("Ya existe un administrador con ese correo");

    const creado = await administradores.crear({
      correo,
      nombre,
      rol: datos.rol,
      barberiaId: datos.rol === "DUENO" ? (datos.barberiaId ?? null) : null,
      hashContrasena: await hasheador.hashear(datos.contrasena),
    });
    await auditoria.registrar(actor, { accion: "administrador.crear", entidad: "administrador", entidadId: creado.id, barberiaId: creado.barberiaId, detalles: { correo, rol: datos.rol } });
    return creado;
  }
}
