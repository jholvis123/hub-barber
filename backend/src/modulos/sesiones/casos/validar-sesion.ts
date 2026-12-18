import type { Reloj } from "../../../compartido/contratos/reloj.js";
import { ErrorNoAutenticado } from "../../../compartido/reglas/error-dominio.js";
import { INACTIVIDAD_MAXIMA_MS, RENOVAR_CADA_MS } from "../reglas/duracion-sesion.js";
import type { SesionValida } from "../contratos/administrador.dto.js";
import type { GeneradorTokens } from "../contratos/generador-tokens.js";
import type { RepositorioAdministradores } from "../contratos/repositorio-administradores.js";
import type { RepositorioSesiones } from "../contratos/repositorio-sesiones.js";

/** Comprueba el token de la cookie en cada petición del panel y alarga la sesión si se está usando. */
export class ValidarSesion {
  constructor(
    private readonly deps: {
      administradores: RepositorioAdministradores;
      sesiones: RepositorioSesiones;
      tokens: GeneradorTokens;
      reloj: Reloj;
    },
  ) {}

  async ejecutar(token: string | undefined): Promise<SesionValida> {
    const { administradores, sesiones, tokens, reloj } = this.deps;
    if (!token) throw new ErrorNoAutenticado("Inicia sesión para continuar");

    const sesion = await sesiones.buscarPorHash(tokens.hash(token));
    const ahora = reloj.ahora();
    if (!sesion) throw new ErrorNoAutenticado("Inicia sesión para continuar");
    if (sesion.expiraEn <= ahora || sesion.caducaEn <= ahora) {
      await sesiones.eliminar(sesion.id);
      throw new ErrorNoAutenticado("Tu sesión venció. Vuelve a iniciar sesión");
    }

    const admin = await administradores.buscarPorId(sesion.administradorId);
    if (!admin || !admin.activo) {
      await sesiones.eliminar(sesion.id);
      throw new ErrorNoAutenticado("Tu cuenta está desactivada");
    }

    if (ahora.getTime() - sesion.ultimoUsoEn.getTime() >= RENOVAR_CADA_MS) {
      const expiraEn = new Date(Math.min(ahora.getTime() + INACTIVIDAD_MAXIMA_MS, sesion.caducaEn.getTime()));
      await sesiones.renovar(sesion.id, expiraEn, ahora);
    }

    const { hashContrasena: _h, activo: _a, ...administrador } = admin;
    return { sesionId: sesion.id, administrador };
  }
}
