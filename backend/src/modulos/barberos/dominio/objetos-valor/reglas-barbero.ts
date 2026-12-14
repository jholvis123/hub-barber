import { ErrorValidacion } from "../../../../compartido/dominio/errores/error-dominio.js";

export function validarNombreBarbero(valor: string): string {
  const nombre = valor.trim();
  if (nombre.length < 2 || nombre.length > 40) throw new ErrorValidacion("El nombre debe tener entre 2 y 40 caracteres");
  return nombre;
}

export function validarEspecialidad(valor: string | null | undefined): string | null {
  const texto = valor?.trim() ?? "";
  if (texto.length > 60) throw new ErrorValidacion("La especialidad admite hasta 60 caracteres");
  return texto || null;
}
