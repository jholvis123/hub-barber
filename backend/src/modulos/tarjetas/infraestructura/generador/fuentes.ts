import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";

/** Fuentes de las tarjetas: las mismas de la web, desde los paquetes @fontsource (formato .woff). */
export interface FuenteTarjeta {
  name: string;
  data: Buffer;
  weight: 400 | 500 | 600 | 700;
  style: "normal" | "italic";
}

const resolver = createRequire(import.meta.url);

const LISTA: (Omit<FuenteTarjeta, "data"> & { archivo: string })[] = [
  { name: "Inter", weight: 400, style: "normal", archivo: "@fontsource/inter/files/inter-latin-400-normal.woff" },
  { name: "Inter", weight: 600, style: "normal", archivo: "@fontsource/inter/files/inter-latin-600-normal.woff" },
  { name: "Inter", weight: 700, style: "normal", archivo: "@fontsource/inter/files/inter-latin-700-normal.woff" },
  { name: "Anton", weight: 400, style: "normal", archivo: "@fontsource/anton/files/anton-latin-400-normal.woff" },
  { name: "Cormorant", weight: 500, style: "normal", archivo: "@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff" },
  { name: "Cormorant", weight: 500, style: "italic", archivo: "@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-italic.woff" },
  { name: "Cormorant", weight: 600, style: "normal", archivo: "@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff" },
];

let cargadas: Promise<FuenteTarjeta[]> | null = null;

/** Se leen del disco una sola vez por proceso. */
export function cargarFuentes(): Promise<FuenteTarjeta[]> {
  cargadas ??= Promise.all(
    LISTA.map(async ({ archivo, ...fuente }) => ({ ...fuente, data: await readFile(resolver.resolve(archivo)) })),
  );
  return cargadas;
}
