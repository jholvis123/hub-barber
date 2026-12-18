/**
 * Árbol de elementos que entiende satori (mismo formato que React, sin necesitar React ni JSX).
 * h("div", { display: "flex" }, "hola", h("span", {...}, "mundo"))
 */
export type Estilo = Record<string, string | number>;

export type Hijo = NodoTarjeta | string | null | false | undefined;

export interface NodoTarjeta {
  type: string;
  props: { style: Estilo; children: (NodoTarjeta | string)[] };
}

export function h(type: string, style: Estilo, ...hijos: Hijo[]): NodoTarjeta {
  // Satori exige flex en todo contenedor con más de un hijo: se pone por defecto.
  return {
    type,
    props: {
      style: { display: "flex", ...style },
      children: hijos.filter((x): x is NodoTarjeta | string => Boolean(x)),
    },
  };
}

/**
 * Lienzo de tamaño fijo con márgenes internos. En satori, el padding se suma al ancho fijado
 * (el contenido se correría y se cortaría), así que el padding va en un contenedor interno.
 */
export function lienzo(ancho: number, alto: number, fondo: Estilo, interior: Estilo, ...hijos: Hijo[]): NodoTarjeta {
  return h(
    "div",
    { width: ancho, height: alto, ...fondo },
    h("div", { flexDirection: "column", flexGrow: 1, ...interior }, ...hijos),
  );
}
