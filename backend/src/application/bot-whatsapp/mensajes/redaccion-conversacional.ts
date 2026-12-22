import type { HechoCatalogo } from "../puertos/interpretador-conversacion.js";

// Cada forma expresa un solo hecho calculado por el servidor. No se aceptan
// frases adicionales, instrucciones, importes ni nombres escritos por el modelo.
const formas: Record<HechoCatalogo, RegExp> = {
  catalogo: /^(?:(?:por ahora |en el catalogo )?(?:tenemos|ofrecemos)|puedes elegir entre|estas son nuestras opciones:) \{\{dato\}\}$/,
  alternativas: /^(?:(?:si[,;]? )?(?:tambien tenemos|tambien ofrecemos)|como alternativa (?:tenemos|esta)|tambien puedes elegir) \{\{dato\}\}$/,
  unico: /^(?:(?:si[,;]? )?(?:por ahora |actualmente )?(?:solo tenemos|solo ofrecemos)|es el unico servicio(?: del catalogo)?:|nuestro unico servicio es) \{\{dato\}\}$/,
  unico_conocido: /^(?:(?:si[,;] )?(?:por ahora )?(?:ese es el unico servicio|solo tenemos ese servicio)|(?:por ahora )?no tenemos (?:otros servicios|mas opciones))$/,
  sin_mas: /^(?:no[,;] )?(?:por ahora |actualmente )?(?:no tenemos (?:otros servicios|mas opciones)|no hay mas (?:opciones|servicios)|esas son todas las opciones)(?: por ahora)?$/,
  precio: /^(?:\{\{dato\}\}|(?:el precio es:|te paso el precio:|el precio del servicio es:) \{\{dato\}\})$/,
  menor_precio: /^(?:la opcion (?:mas economica|mas barata) es|si buscas algo mas (?:economico|barato)[,;] (?:tienes|esta)|por menos puedes elegir) \{\{dato\}\}$/,
  sin_menor_precio: /^(?:por ahora )?(?:no tenemos una opcion mas (?:economica|barata)|no hay una opcion de menor precio|ese es el menor precio del catalogo)$/,
  comparacion: /^(?:si comparas los precios[,;]|la comparacion es sencilla:|los precios son:|te comparo las dos opciones:) \{\{dato\}\}$/,
  falta_comparacion: /^(?:que servicios quieres comparar|cuales quieres comparar|entre cuales estas dudando)$/,
  falta_referencia: /^(?:de que servicio quieres saber el precio|a que servicio te refieres|que servicio tienes en mente)$/,
  servicio_no_encontrado: /^(?:no tenemos ese servicio(?: en el catalogo)?|no encuentro ese servicio en el catalogo|ese servicio no figura en el catalogo)$/,
  aclarar_estilo: /^(?:que (?:estilo|tipo de corte) (?:buscas|prefieres|tienes en mente)|quieres (?:un cambio|algo distinto|algo facil de mantener)(?: o (?:algo facil de mantener|un cambio|mantener tu estilo))?|buscas algo (?:clasico|practico|facil de mantener)(?: o prefieres (?:un cambio|otro estilo))?)$/,
  sugerencia: /^(?:podrias (?:elegir|probar)|te sugiero|una opcion (?:seria|es)|si quieres algo distinto[,;] podrias probar) \{\{dato\}\}$/,
  fuera_presupuesto: /^(?:no (?:tenemos|hay) (?:opciones|servicios) (?:dentro de|para) ese presupuesto|ningun servicio entra en ese presupuesto)$/,
  sin_catalogo: /^(?:por ahora )?(?:no tenemos servicios activos|no hay servicios activos en el catalogo)$/,
};

export function redactarHechoCatalogo(hecho: HechoCatalogo, propuesta?: string | null, dato?: string) {
  return interpolar(formas[hecho], propuesta, dato);
}

const formasResumen = {
  agenda: /^(?:(?:encontre estas opciones|tengo estos horarios):|te puedo ofrecer|hay campo en) \{\{dato\}\}$/,
  horarios: /^(?:te cuento|revise la agenda): \{\{dato\}\}$/,
  propuesta: /^(?:te propongo|puedo ofrecerte|te cuento): \{\{dato\}\}$/,
  citas: /^(?:sobre tus citas|sobre tus reservas|te cuento): \{\{dato\}\}$/,
};

export function redactarResumenVerificado(tipo: keyof typeof formasResumen, propuesta: string, dato: string) {
  return interpolar(formasResumen[tipo], propuesta, dato);
}

function interpolar(patron: RegExp, propuesta?: string | null, dato?: string) {
  if (!propuesta || propuesta.length > 180 || !/^[\p{L} ,.;:¡!¿?{}]+$/u.test(propuesta)) return null;
  const texto = propuesta.trim().replace(/ +/g, " ");
  const forma = texto.toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "")
    .replace(/^[¿¡]+|[.?!]+$/g, "");
  if (!patron.test(forma) || texto.includes("{{dato}}") !== (dato !== undefined)) return null;
  if (dato === undefined) return texto;
  const plantilla = /\{\{dato\}\}[.!?]$/.test(texto) && /[.!?]$/.test(dato) ? texto.slice(0, -1) : texto;
  return plantilla.replace("{{dato}}", () => dato);
}
