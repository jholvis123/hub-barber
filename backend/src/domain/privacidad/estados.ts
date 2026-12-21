import { ErrorReglaNegocio } from "../compartido/error-dominio.js";

type Estado = "pendiente" | "en_revision" | "verificada" | "resuelta" | "rechazada";

const transiciones: Record<Estado, readonly Estado[]> = {
  pendiente: ["en_revision", "rechazada"],
  en_revision: ["verificada", "rechazada"],
  verificada: ["resuelta", "rechazada"],
  resuelta: [],
  rechazada: [],
};

export function comprobarCambioPrivacidad(actual: Estado, siguiente: Estado, conVerificacion: boolean) {
  if (!transiciones[actual].includes(siguiente)) throw new ErrorReglaNegocio("El cambio de estado no está permitido.");
  if (siguiente === "verificada" && !conVerificacion) throw new ErrorReglaNegocio("Registra cómo verificaste la identidad.");
}

export function solicitudAbierta(estado: Estado) {
  return estado !== "resuelta" && estado !== "rechazada";
}
