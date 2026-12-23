import type { BarberoPublico, ServicioPublico } from "@bar/shared";

/** Imagen fija de un servicio: su foto o la portada de su video. */
export function imagenServicio(s: ServicioPublico): string | null {
  if (!s.media) return null;
  return s.media.tipo === "foto" ? s.media.url : s.media.portadaUrl;
}

/** Foto para la historia del perfil: de cuerpo entero si la hay. */
export function fotoPerfil(b: BarberoPublico): string | null {
  return b.fotoCuerpoUrl ?? b.fotoUrl;
}

/** El servicio más barato de la lista ("desde Bs 50"). */
export function precioDesde(servicios: ServicioPublico[]): string | null {
  const barato = servicios.reduce<ServicioPublico | null>((min, s) => (!min || s.precioCentavos < min.precioCentavos ? s : min), null);
  return barato?.precioTexto ?? null;
}
