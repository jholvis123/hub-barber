import { conAlfa, textoSobre } from "../../../dominio/objetos-valor/color.js";
import { h } from "../../generador/nodo.js";
import { ALTO_TARJETA, ANCHO_TARJETA, type PlantillaTarjeta } from "../contrato.js";

/** Diseño neutro: sirve para cualquier barbería y es el respaldo si un tema no tiene tarjeta propia. */
export const plantillaBase: PlantillaTarjeta = {
  id: "base",
  ancho: ANCHO_TARJETA,
  alto: ALTO_TARJETA,
  acento: "#1F6FEB",
  construir(d, acento) {
    const dato = (etiqueta: string, valor: string) =>
      h(
        "div",
        { flexDirection: "column", gap: 6, width: "50%", marginBottom: 36 },
        h("div", { fontSize: 26, color: "#6B7280", letterSpacing: 2 }, etiqueta.toUpperCase()),
        h("div", { fontSize: 40, fontWeight: 600, color: "#111827" }, valor),
      );

    return h(
      "div",
      { width: ANCHO_TARJETA, height: ALTO_TARJETA, flexDirection: "column", backgroundColor: "#F3F4F6", fontFamily: "Inter" },
      h(
        "div",
        {
          flexDirection: "column",
          padding: "88px 88px 120px",
          backgroundColor: acento,
          backgroundImage: `linear-gradient(135deg, ${acento} 0%, ${conAlfa(acento, 0.8)} 100%)`,
          color: textoSobre(acento),
        },
        h("div", { fontSize: 30, fontWeight: 600, letterSpacing: 4, opacity: 0.85 }, d.nombreBarberia.toUpperCase()),
        h("div", { fontSize: 104, fontWeight: 700, marginTop: 40, lineHeight: 1.05 }, "¡Cita agendada!"),
        d.nombreCliente && h("div", { fontSize: 40, marginTop: 20, opacity: 0.9 }, `Te esperamos, ${d.nombreCliente}.`),
      ),
      h(
        "div",
        {
          flexDirection: "column",
          margin: "-64px 64px 0",
          padding: 64,
          borderRadius: 40,
          backgroundColor: "#FFFFFF",
          boxShadow: "0 20px 50px rgba(0, 0, 0, 0.12)",
        },
        h("div", { fontSize: 150, fontWeight: 700, color: "#111827", lineHeight: 1 }, d.horaTexto),
        h("div", { fontSize: 38, fontWeight: 600, color: acento, marginTop: 16 }, d.fechaTexto),
        h("div", { height: 2, backgroundColor: "#E5E7EB", marginTop: 48, marginBottom: 48 }),
        h("div", { flexWrap: "wrap" }, dato("Servicio", d.servicio), dato("Barbero", d.barbero), dato("Total", d.precioTexto), dato("Código", d.codigo)),
      ),
      d.direccion && h("div", { fontSize: 30, color: "#6B7280", margin: "auto 88px 72px" }, d.direccion),
    );
  },
};
