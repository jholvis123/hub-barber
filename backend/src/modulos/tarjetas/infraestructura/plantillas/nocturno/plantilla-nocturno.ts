import { conAlfa, textoSobre } from "../../../dominio/objetos-valor/color.js";
import { h, lienzo } from "../../generador/nodo.js";
import { ALTO_TARJETA, ANCHO_TARJETA, type PlantillaTarjeta } from "../contrato.js";

/** Oscuro, tipografía condensada en mayúsculas y un resplandor del color de marca. */
export const plantillaNocturno: PlantillaTarjeta = {
  id: "nocturno",
  ancho: ANCHO_TARJETA,
  alto: ALTO_TARJETA,
  acento: "#FF6A13",
  construir(d, acento) {
    const fila = (etiqueta: string, valor: string) =>
      h(
        "div",
        { justifyContent: "space-between", alignItems: "center", fontSize: 36 },
        h("div", { color: "#8E8A84" }, etiqueta),
        h("div", { color: "#F4F1EC", fontWeight: 600, maxWidth: 560, textAlign: "right" }, valor),
      );

    return lienzo(
      ANCHO_TARJETA,
      ALTO_TARJETA,
      {
        backgroundColor: "#0E0F12",
        backgroundImage: `radial-gradient(circle at 50% -10%, ${conAlfa(acento, 0.55)} 0%, ${conAlfa(acento, 0)} 62%)`,
        color: "#F4F1EC",
        fontFamily: "Inter",
      },
      { padding: 80 },
      h(
        "div",
        { justifyContent: "space-between", fontSize: 28, fontWeight: 600, letterSpacing: 6, color: "#B9B4AC" },
        h("div", {}, d.nombreBarberia.toUpperCase()),
        h("div", {}, `#${d.codigo}`),
      ),
      h(
        "div",
        { flexDirection: "column", marginTop: 64 },
        h("div", { fontFamily: "Anton", fontSize: 136, lineHeight: 1, color: "#FFFFFF" }, "¡CITA"),
        h("div", { fontFamily: "Anton", fontSize: 136, lineHeight: 1, color: acento }, "AGENDADA!"),
        h("div", { width: 150, height: 14, backgroundColor: acento, marginTop: 28 }),
        d.nombreCliente && h("div", { fontSize: 40, color: "#CFCAC2", marginTop: 32 }, `${d.nombreCliente}, te esperamos.`),
      ),
      h(
        "div",
        {
          flexDirection: "column",
          marginTop: "auto",
          padding: 52,
          borderRadius: 36,
          backgroundColor: "#17181C",
          border: "2px solid #2A2B31",
        },
        h(
          "div",
          { alignItems: "flex-end", justifyContent: "space-between" },
          h("div", { fontFamily: "Anton", fontSize: 150, lineHeight: 1 }, d.horaTexto),
          h(
            "div",
            {
              padding: "14px 26px",
              borderRadius: 999,
              backgroundColor: acento,
              color: textoSobre(acento),
              fontSize: 30,
              fontWeight: 700,
              letterSpacing: 2,
              marginBottom: 16,
            },
            d.precioTexto.toUpperCase(),
          ),
        ),
        h("div", { fontSize: 34, fontWeight: 600, letterSpacing: 3, color: acento, marginTop: 20 }, d.fechaTexto.toUpperCase()),
        h("div", { height: 2, backgroundColor: "#2A2B31", marginTop: 34, marginBottom: 30 }),
        h("div", { flexDirection: "column", gap: 22 }, fila("Servicio", d.servicio), fila("Barbero", d.barbero)),
      ),
      d.direccion && h("div", { fontSize: 30, color: "#8E8A84", marginTop: 32 }, d.direccion),
    );
  },
};
