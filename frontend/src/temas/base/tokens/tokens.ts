import type { TokensTema } from "../../contrato";

/** Tema base: sobrio y neutro. Los demás temas heredan y cambian solo lo que necesitan. */
export const tokensBase: TokensTema = {
  fondo: "#f5f5f4",
  superficie: "#ffffff",
  superficieAlt: "#e7e5e4",
  texto: "#1c1917",
  textoSuave: "#78716c",
  acento: "#1c1917",
  sobreAcento: "#fafaf9",
  borde: "#e7e5e4",
  radio: "14px",
  fuenteTitulo: "'Inter Variable', system-ui, sans-serif",
  fuenteCuerpo: "'Inter Variable', system-ui, sans-serif",
  transformTitulo: "none",
  pesoTitulo: "700",
  espaciadoTitulo: "-0.02em",
  colorNavegador: "#f5f5f4",
};
