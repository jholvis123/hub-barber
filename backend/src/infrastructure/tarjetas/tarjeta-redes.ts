import { Resvg } from "@resvg/resvg-js";
import satori from "satori";
import { colorHex } from "../../application/tarjetas/color.js";
import type { DatosTarjetaRedesDto } from "../../application/tarjetas/dto/datos-tarjeta-redes.dto.js";
import type { RenderizadorTarjetaRedes } from "../../application/tarjetas/puertos/renderizador-tarjeta-redes.js";
import type { RedSocial } from "../../domain/guion-bot/ficha-bot.js";
import { cargarFuentes } from "./fuentes.js";
import { h, type NodoTarjeta } from "./nodo.js";

export const ANCHO_TARJETA_REDES = 1200;
export const ALTO_TARJETA_REDES = 1080;
const ACENTO = "#FF6A13";
const FRASE = "Cortes nuevos, promociones y el día a día de la barbería.";

/** Íconos de cada red (trazos propios, en blanco sobre el color de la red). */
const ICONOS: Record<RedSocial, { nombre: string; fondo: string; borde?: string; svg: string }> = {
  instagram: {
    nombre: "Instagram", fondo: "#D62976",
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r="1" fill="#fff" stroke="none"/></svg>',
  },
  tiktok: {
    nombre: "TikTok", fondo: "#000000", borde: "#3B4A54",
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#fff"><path d="M15.5 3c.4 2.7 2 4.3 4.6 4.6v3.3c-1.7 0-3.3-.5-4.6-1.4V15.4a6.1 6.1 0 1 1-6.1-6.1v3.4a2.7 2.7 0 1 0 2.7 2.7V3z"/></svg>',
  },
  facebook: {
    nombre: "Facebook", fondo: "#1877F2",
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#fff"><path d="M13.6 21v-7.4h2.6l.4-3.1h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.3c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.3H7.9v3.1h2.6V21z"/></svg>',
  },
};

const img = (svg: string, lado: number): NodoTarjeta => ({
  type: "img",
  props: { src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`, width: lado, height: lado, style: { display: "flex" }, children: [] },
} as unknown as NodoTarjeta);

/** Nombres largos bajan de tamaño para que entren en dos líneas sin tocar el aro. */
function tamanoNombre(nombre: string): number {
  const largo = [...nombre].length;
  return largo <= 18 ? 118 : largo <= 26 ? 96 : largo <= 36 ? 76 : 60;
}

/** El diseño aprobado: presentación arriba (Síguenos en redes, nombre, frase y aro de marca) y una columna por red. */
export function construirTarjetaRedes(d: DatosTarjetaRedesDto): NodoTarjeta {
  const acento = colorHex(d.colorPrimario) ?? ACENTO;
  const columna = (red: RedSocial, i: number) => {
    const icono = ICONOS[red];
    return h("div", {
      flex: 1, flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 26,
      borderLeft: i === 0 ? "0px solid #2F3B43" : "4px solid #2F3B43",
    },
    h("div", {
      width: 168, height: 168, borderRadius: 999, backgroundColor: icono.fondo, alignItems: "center", justifyContent: "center",
      border: icono.borde ? `4px solid ${icono.borde}` : `0px solid ${icono.fondo}`,
    }, img(icono.svg, 88)),
    h("div", { fontSize: 44, color: "#E9EDEF" }, icono.nombre));
  };
  return h("div", { width: ANCHO_TARJETA_REDES, height: ALTO_TARJETA_REDES, flexDirection: "column", backgroundColor: "#202C33", fontFamily: "Inter" },
    h("div", {
      position: "relative", flexDirection: "column", margin: 16, borderRadius: 32, backgroundColor: "#111111",
      padding: "72px 72px 64px", height: 600, overflow: "hidden",
    },
    h("div", { position: "absolute", right: -150, top: -150, width: 336, height: 336, borderRadius: 999, border: `40px solid ${acento}` }),
    h("div", { fontSize: 44, letterSpacing: 8, color: acento, fontWeight: 700 }, "SÍGUENOS EN REDES"),
    h("div", { fontFamily: "Anton", fontSize: tamanoNombre(d.nombreBarberia), lineHeight: 1.12, color: "#FFFFFF", maxWidth: 760, marginTop: 30, letterSpacing: 3 },
      d.nombreBarberia.toUpperCase()),
    h("div", { fontSize: 48, lineHeight: 1.4, color: "#B9C1C6", marginTop: "auto", maxWidth: 1000 }, FRASE)),
    h("div", { flex: 1, borderTop: "4px solid #2F3B43" }, ...d.redes.slice(0, 3).map(columna)));
}

export class RenderizadorTarjetaRedesSatori implements RenderizadorTarjetaRedes {
  async renderizarRedes(datos: DatosTarjetaRedesDto): Promise<Uint8Array> {
    const svg = await satori(construirTarjetaRedes(datos) as Parameters<typeof satori>[0], {
      width: ANCHO_TARJETA_REDES, height: ALTO_TARJETA_REDES, fonts: await cargarFuentes(),
    });
    return new Resvg(svg, { fitTo: { mode: "width", value: ANCHO_TARJETA_REDES } }).render().asPng();
  }
}
