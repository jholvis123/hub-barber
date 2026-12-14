import { h, lienzo } from "../../generador/nodo.js";
import { ALTO_TARJETA, ANCHO_TARJETA, type PlantillaTarjeta } from "../contrato.js";

/** Claro y elegante: crema, serif en cursiva y un marco en arco, como la web editorial. */
export const plantillaEditorial: PlantillaTarjeta = {
  id: "editorial",
  ancho: ANCHO_TARJETA,
  alto: ALTO_TARJETA,
  acento: "#9C6B4E",
  construir(d, acento) {
    const tinta = "#2B2622";
    const suave = "#7A7068";
    const [diaSemana = "", dia = "", ...resto] = d.fechaTexto.split(" ");

    return lienzo(
      ANCHO_TARJETA,
      ALTO_TARJETA,
      { backgroundColor: "#F4EEE4", color: tinta, fontFamily: "Inter" },
      { alignItems: "center", padding: "80px 96px 64px" },
      h("div", { fontSize: 26, fontWeight: 600, letterSpacing: 10, color: suave }, d.nombreBarberia.toUpperCase()),
      h("div", { width: 120, height: 2, backgroundColor: acento, marginTop: 28 }),
      h(
        "div",
        { flexDirection: "column", alignItems: "center", marginTop: 36, fontFamily: "Cormorant", fontStyle: "italic", fontWeight: 500, fontSize: 92, lineHeight: 1.05 },
        h("div", {}, "Tu cita está"),
        h("div", {}, "reservada"),
      ),
      d.nombreCliente && h("div", { fontFamily: "Cormorant", fontSize: 44, color: suave, marginTop: 12 }, `para ${d.nombreCliente}`),
      h(
        "div",
        {
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          width: 600,
          height: 560,
          marginTop: 48,
          border: `3px solid ${acento}`,
          borderTopLeftRadius: 300,
          borderTopRightRadius: 300,
          backgroundColor: "#FBF8F3",
        },
        h("div", { fontSize: 26, fontWeight: 600, letterSpacing: 8, color: suave, marginTop: 64 }, diaSemana.toUpperCase()),
        h("div", { fontFamily: "Cormorant", fontWeight: 600, fontSize: 170, lineHeight: 1, marginTop: 8, marginBottom: 52 }, dia),
        h("div", { fontSize: 26, fontWeight: 600, letterSpacing: 8, color: suave }, resto.join(" ").toUpperCase()),
        h("div", { width: 80, height: 2, backgroundColor: acento, marginTop: 30, marginBottom: 22 }),
        h("div", { fontFamily: "Cormorant", fontWeight: 600, fontSize: 96, lineHeight: 1, color: acento }, d.horaTexto),
      ),
      h(
        "div",
        { marginTop: 48, fontSize: 32, color: tinta, gap: 18, alignItems: "center" },
        h("div", {}, d.servicio),
        h("div", { color: acento }, "·"),
        h("div", {}, d.barbero),
        h("div", { color: acento }, "·"),
        h("div", { fontWeight: 600 }, d.precioTexto),
      ),
      h(
        "div",
        { marginTop: "auto", width: "100%", justifyContent: "space-between", fontSize: 24, color: suave },
        h("div", {}, d.direccion ?? ""),
        h("div", { letterSpacing: 4 }, `N.º ${d.codigo}`),
      ),
    );
  },
};
