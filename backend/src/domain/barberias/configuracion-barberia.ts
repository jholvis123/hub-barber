import { ErrorValidacion } from "../compartido/error-dominio.js";

/** Temas que existen en la web y en las tarjetas. */
export const TEMAS = ["base", "editorial", "nocturno", "salon"] as const;
export type Tema = (typeof TEMAS)[number];

/** Rutas de la web que no pueden ser el slug de una barbería. */
const SLUGS_RESERVADOS = new Set([
  "admin", "api", "archivos", "panel", "salud", "www", "assets", "static", "app", "login",
  "privacidad", "terminos", "eliminacion-de-datos", "solicitudes-privacidad",
]);

export function validarSlug(valor: string): string {
  const slug = valor.trim().toLowerCase();
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 2 || slug.length > 60) {
    throw new ErrorValidacion("El enlace solo puede tener minúsculas, números y guiones (ej. barberia-central)");
  }
  if (SLUGS_RESERVADOS.has(slug)) throw new ErrorValidacion(`"${slug}" está reservado, elige otro`);
  return slug;
}

export function validarTema(valor: string): Tema {
  if (!(TEMAS as readonly string[]).includes(valor)) throw new ErrorValidacion(`Tema desconocido: ${valor}`);
  return valor as Tema;
}

export function validarZonaHoraria(zona: string): string {
  try {
    new Intl.DateTimeFormat("es", { timeZone: zona });
    return zona;
  } catch {
    throw new ErrorValidacion(`Zona horaria inválida: ${zona}`);
  }
}

/** Ajustes visuales sobre el tema. */
export interface Marca {
  colorPrimario?: string;
  colorFondo?: string;
  /** Texto corto que algunos temas usan como logo. */
  logoTexto?: string;
}

const HEX = /^#[0-9a-fA-F]{6}$/;

export function validarMarca(marca: Marca): Marca {
  const limpia: Marca = {};
  for (const clave of ["colorPrimario", "colorFondo"] as const) {
    const color = marca[clave];
    if (color === undefined || color === "") continue;
    if (!HEX.test(color)) throw new ErrorValidacion(`${clave} debe ser un color como #FF6A13`);
    limpia[clave] = color.toUpperCase();
  }
  if (marca.logoTexto !== undefined && marca.logoTexto.trim() !== "") {
    const logo = marca.logoTexto.trim();
    if (logo.length > 12) throw new ErrorValidacion("El texto del logo admite hasta 12 caracteres");
    limpia.logoTexto = logo;
  }
  return limpia;
}

/** Barbero y hora siempre se eligen; elegir servicio es opcional. */
export function pasosReserva(pedirServicio: boolean): string[] {
  return pedirServicio ? ["barbero", "servicio", "hora"] : ["barbero", "hora"];
}

export function pideServicio(pasos: readonly string[]): boolean {
  return pasos.includes("servicio");
}

export function validarNombreBarberia(valor: string): string {
  const nombre = valor.trim();
  if (nombre.length < 2 || nombre.length > 80) throw new ErrorValidacion("El nombre debe tener entre 2 y 80 caracteres");
  return nombre;
}
