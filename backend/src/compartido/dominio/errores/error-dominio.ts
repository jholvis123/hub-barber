/**
 * Errores de negocio. El dominio solo lanza estos errores;
 * la capa de presentación decide cómo traducirlos a HTTP.
 */
export abstract class ErrorDominio extends Error {
  abstract readonly codigo: string;

  constructor(mensaje: string) {
    super(mensaje);
    this.name = new.target.name;
  }
}

/** El recurso pedido no existe (o no pertenece a la barbería). */
export class ErrorNoEncontrado extends ErrorDominio {
  readonly codigo = "NO_ENCONTRADO";
}

/** La operación choca con el estado actual (ej. horario ya ocupado). */
export class ErrorConflicto extends ErrorDominio {
  readonly codigo = "CONFLICTO";
}

/** Se violó una regla de negocio (ej. cancelar una reserva ya completada). */
export class ErrorReglaNegocio extends ErrorDominio {
  readonly codigo = "REGLA_NEGOCIO";
}

/** Datos de entrada con formato inválido (ej. teléfono mal escrito). */
export class ErrorValidacion extends ErrorDominio {
  readonly codigo = "VALIDACION";
}

/** Falta un permiso válido para la operación (ej. enlace vencido o de otra reserva). */
export class ErrorNoAutorizado extends ErrorDominio {
  readonly codigo = "NO_AUTORIZADO";
}

/** No hay sesión válida (falta iniciar sesión o venció). */
export class ErrorNoAutenticado extends ErrorDominio {
  readonly codigo = "NO_AUTENTICADO";
}

/** Demasiados intentos seguidos; hay que esperar. */
export class ErrorDemasiadosIntentos extends ErrorDominio {
  readonly codigo = "DEMASIADOS_INTENTOS";

  constructor(mensaje: string, readonly segundosEspera: number) {
    super(mensaje);
  }
}
