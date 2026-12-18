import type { RegistroAuditoria } from "../../../compartido/contratos/registro-auditoria.js";
import type { Reloj } from "../../../compartido/contratos/reloj.js";
import { ErrorDemasiadosIntentos, ErrorNoAutenticado } from "../../../compartido/reglas/error-dominio.js";
import { normalizarCorreo } from "../reglas/correo.js";
import { DURACION_MAXIMA_MS, INACTIVIDAD_MAXIMA_MS } from "../reglas/duracion-sesion.js";
import type { SesionIniciada } from "../contratos/administrador.dto.js";
import type { GeneradorTokens } from "../contratos/generador-tokens.js";
import type { HasheadorContrasenas } from "../contratos/hasheador-contrasenas.js";
import type { LimitadorIntentos } from "../contratos/limitador-intentos.js";
import type { RepositorioAdministradores } from "../contratos/repositorio-administradores.js";
import type { RepositorioSesiones } from "../contratos/repositorio-sesiones.js";

export interface DatosInicioSesion {
  correo: string;
  contrasena: string;
  ip: string | null;
  agente: string | null;
}

const MENSAJE_FALLO = "Correo o contraseña incorrectos";

export class IniciarSesion {
  /** Hash de una contraseña cualquiera: si el correo no existe se compara igual, y la respuesta tarda lo mismo. */
  private hashSenuelo: Promise<string> | null = null;

  constructor(
    private readonly deps: {
      administradores: RepositorioAdministradores;
      sesiones: RepositorioSesiones;
      hasheador: HasheadorContrasenas;
      tokens: GeneradorTokens;
      limitador: LimitadorIntentos;
      auditoria: RegistroAuditoria;
      reloj: Reloj;
    },
  ) {}

  async ejecutar(datos: DatosInicioSesion): Promise<SesionIniciada> {
    const { administradores, sesiones, hasheador, tokens, limitador, auditoria, reloj } = this.deps;

    let correo: string;
    try {
      correo = normalizarCorreo(datos.correo);
    } catch {
      throw new ErrorNoAutenticado(MENSAJE_FALLO);
    }

    // Dos contadores: por cuenta (frena a quien prueba contraseñas) y por IP (a quien prueba cuentas).
    const claves = [`cuenta|${correo}`, `ip|${datos.ip ?? "?"}`];
    const espera = Math.max(...claves.map((c) => limitador.segundosBloqueo(c)));
    if (espera > 0) {
      throw new ErrorDemasiadosIntentos(`Demasiados intentos. Prueba de nuevo en ${Math.ceil(espera / 60)} min`, espera);
    }

    const admin = await administradores.buscarPorCorreo(correo);
    this.hashSenuelo ??= hasheador.hashear("senuelo-para-igualar-tiempos");
    const correcta = await hasheador.verificar(datos.contrasena, admin?.hashContrasena ?? (await this.hashSenuelo));

    if (!admin || !admin.activo || !correcta) {
      claves.forEach((c) => limitador.registrarFallo(c));
      await auditoria.registrar(admin ? { administradorId: admin.id, ip: datos.ip } : null, {
        accion: "sesion.fallida",
        entidad: "administrador",
        entidadId: admin?.id ?? null,
        detalles: { correo, motivo: !admin ? "no-existe" : !admin.activo ? "inactivo" : "contrasena" },
      });
      throw new ErrorNoAutenticado(MENSAJE_FALLO);
    }
    limitador.limpiar(`cuenta|${correo}`);

    const ahora = reloj.ahora();
    const token = tokens.nuevo();
    const caducaEn = new Date(ahora.getTime() + DURACION_MAXIMA_MS);
    await sesiones.crear({
      administradorId: admin.id,
      hashToken: tokens.hash(token),
      expiraEn: new Date(ahora.getTime() + INACTIVIDAD_MAXIMA_MS),
      caducaEn,
      ip: datos.ip,
      agente: datos.agente?.slice(0, 300) ?? null,
    });
    await administradores.registrarIngreso(admin.id, ahora);
    await auditoria.registrar({ administradorId: admin.id, ip: datos.ip }, { accion: "sesion.iniciar", entidad: "administrador", entidadId: admin.id });

    const { hashContrasena: _h, activo: _a, ...administrador } = admin;
    return { token, caducaEn, administrador };
  }
}
