import { ErrorValidacion } from "../../../../compartido/dominio/errores/error-dominio.js";

export const LARGO_MINIMO_CONTRASENA = 12;

/** Reglas para contraseñas nuevas. Largo antes que símbolos raros: una frase es más segura y fácil de recordar. */
export function validarContrasenaNueva(contrasena: string, correo: string): void {
  if (contrasena.length < LARGO_MINIMO_CONTRASENA) {
    throw new ErrorValidacion(`La contraseña debe tener al menos ${LARGO_MINIMO_CONTRASENA} caracteres`);
  }
  if (contrasena.length > 200) throw new ErrorValidacion("La contraseña es demasiado larga");
  if (new Set(contrasena).size < 5) throw new ErrorValidacion("La contraseña es demasiado repetitiva");
  if (contrasena.toLowerCase().includes(correo.split("@")[0] ?? correo)) {
    throw new ErrorValidacion("La contraseña no puede contener el correo");
  }
}
