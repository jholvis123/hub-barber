/** Árbol de elementos para satori, sin React. */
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

/** Lienzo de tamaño fijo con márgenes internos. */
export function lienzo(ancho: number, alto: number, fondo: Estilo, interior: Estilo, ...hijos: Hijo[]): NodoTarjeta {
  return h(
    "div",
    { width: ancho, height: alto, ...fondo },
    h("div", { flexDirection: "column", flexGrow: 1, ...interior }, ...hijos),
  );
}
