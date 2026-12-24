import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import type { DatosImagenSellos } from "../../application/fidelidad/puertos/imagen-tarjeta-sellos.js";
import { cargarFuentes } from "./fuentes.js";
import { h, type NodoTarjeta } from "./nodo.js";

export const ANCHO_TARJETA_SELLOS = 1080;
export const ALTO_TARJETA_SELLOS = 1350;
const FONDO = "#17140F";
const DORADO = "#D4A84B";
const CREMA = "#F5EFE2";
const APAGADO = "#8C8270";
const LINEA = "#5A5244";

const TIJERAS = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${FONDO}" stroke-width="2" stroke-linecap="round"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.12 15.88M14.47 14.48 20 20M8.12 8.12 12 12"/></svg>`;
const regalo = (color: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12v10H4V12M2 7h20v5H2zM12 22V7M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/></svg>`;

const img = (svg: string, lado: number): NodoTarjeta => ({
  type: "img",
  props: { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, width: lado, height: lado, style: { display: "flex" }, children: [] },
} as unknown as NodoTarjeta);

/** Nombres largos bajan de tamaño para no salirse. */
function tamanoNombre(nombre: string): number {
  const largo = [...nombre].length;
  return largo <= 18 ? 84 : largo <= 26 ? 68 : largo <= 36 ? 54 : 44;
}

/** Columnas según cuántos sellos tiene la tarjeta, para que siempre entren en el espacio. */
export function columnasSellos(meta: number): number {
  return meta <= 6 ? 3 : meta <= 12 ? 4 : 5;
}

function sello(i: number, llenos: number, meta: number, lado: number): NodoTarjeta {
  const base = { width: lado, height: lado, borderRadius: 999, alignItems: "center", justifyContent: "center" };
  if (i < llenos) return h("div", { ...base, backgroundColor: DORADO }, img(TIJERAS, Math.round(lado * 0.45)));
  if (i === meta - 1) return h("div", { ...base, border: `6px solid ${DORADO}` }, img(regalo(DORADO), Math.round(lado * 0.42)));
  return h("div", { ...base, border: `5px dashed ${LINEA}`, color: APAGADO, fontSize: Math.round(lado * 0.3) }, String(i + 1));
}

/** Estilo «clásico»: negro y dorado, un círculo por sello y el último con el premio. */
export function construirTarjetaSellos(d: DatosImagenSellos): NodoTarjeta {
  const meta = Math.max(1, d.meta);
  const llenos = Math.min(Math.max(0, d.sellos), meta);
  const marco = { width: ANCHO_TARJETA_SELLOS, height: ALTO_TARJETA_SELLOS, backgroundColor: FONDO, fontFamily: "Inter", color: CREMA };
  // Satori suma el padding del lienzo a su alto: el padding va en un hijo que lo llena.
  const lienzo = (interior: Record<string, string | number>, ...hijos: NodoTarjeta[]) => h("div", marco, h("div", { flex: 1, ...interior }, ...hijos));
  const encabezado = [
    h("div", { fontSize: 34, letterSpacing: 7, color: DORADO, fontWeight: 700 }, "TARJETA DE SELLOS"),
    h("div", { fontSize: tamanoNombre(d.barberia), fontWeight: 700, lineHeight: 1.1, marginTop: 16, maxWidth: 900 }, d.barberia),
  ];
  if (d.premioListo) {
    return lienzo({ padding: 32 },
      h("div", { flex: 1, flexDirection: "column", border: `8px solid ${DORADO}`, borderRadius: 48, padding: "64px 72px" },
        ...encabezado,
        h("div", { flex: 1, flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center" },
          h("div", { width: 300, height: 300, borderRadius: 999, backgroundColor: DORADO, alignItems: "center", justifyContent: "center" }, img(regalo(FONDO), 150)),
          h("div", { fontSize: 96, fontWeight: 700, marginTop: 56 }, "¡Ganaste!"),
          h("div", { fontSize: 64, fontWeight: 700, color: DORADO, marginTop: 12, maxWidth: 860, justifyContent: "center" }, d.premio),
          h("div", { fontSize: 38, color: "#CFC6B4", marginTop: 36, maxWidth: 800, lineHeight: 1.35, justifyContent: "center" },
            `Completaste tus ${meta} sellos. Muestra esta imagen en tu próxima visita.`))));
  }
  const columnas = columnasSellos(meta);
  const hueco = 40;
  const filas = Math.ceil(meta / columnas);
  const lado = Math.floor(Math.min((900 - (columnas - 1) * hueco) / columnas, (700 - (filas - 1) * hueco) / filas));
  const faltan = meta - llenos;
  return lienzo({ flexDirection: "column", padding: "96px 90px 96px" },
    ...encabezado,
    // Filas armadas a mano: satori no reparte bien el salto de línea con gap.
    h("div", { flexDirection: "column", gap: hueco, marginTop: 72 },
      ...Array.from({ length: filas }, (_, f) => h("div", { gap: hueco },
        ...Array.from({ length: Math.min(columnas, meta - f * columnas) }, (_, c) => sello(f * columnas + c, llenos, meta, lado))))),
    h("div", { flexDirection: "column", marginTop: "auto", width: 900 },
      h("div", { width: 900, height: 24, borderRadius: 12, backgroundColor: "#3A342A" },
        h("div", { width: Math.max(24, Math.round((llenos / meta) * 900)), height: 24, borderRadius: 12, backgroundColor: DORADO })),
      h("div", { fontSize: 44, marginTop: 32, width: 900 },
        h("div", { fontWeight: 700, marginRight: 16 }, `${llenos} de ${meta}`),
        h("div", { color: "#CFC6B4" }, `· ${faltan === 1 ? "falta 1" : `faltan ${faltan}`} para tu premio`))));
}

/** Dibuja la tarjeta como SVG (satori) y la pasa a PNG (resvg). */
export async function dibujarTarjetaSellos(datos: DatosImagenSellos): Promise<Uint8Array> {
  const svg = await satori(construirTarjetaSellos(datos) as Parameters<typeof satori>[0], {
    width: ANCHO_TARJETA_SELLOS, height: ALTO_TARJETA_SELLOS, fonts: await cargarFuentes(),
  });
  return new Resvg(svg, { fitTo: { mode: "width", value: ANCHO_TARJETA_SELLOS } }).render().asPng();
}
