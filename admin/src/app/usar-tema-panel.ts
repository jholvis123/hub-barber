import { useLayoutEffect } from "react";
import { acentoDePanel } from "../core/utilidades/color";

const COLOR_BARRA_NEUTRO = "#f3f3f1";

/**
 * Pinta todo el documento (también diálogos y avisos) con el tema del panel:
 * `null` = blanco y negro (superadmin); un color = el de la web de reservas de la barbería.
 */
export function useTemaPanel(marca: { colorPrimario: string | null | undefined } | null) {
  const color = marca ? (marca.colorPrimario ?? "") : null;

  useLayoutEffect(() => {
    const raiz = document.documentElement;
    const barra = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (color === null) {
      barra?.setAttribute("content", COLOR_BARRA_NEUTRO);
      return;
    }
    const { acento, sobreAcento } = acentoDePanel(color);
    raiz.classList.add("tema-marca");
    raiz.style.setProperty("--color-acento", acento);
    raiz.style.setProperty("--color-sobre-acento", sobreAcento);
    barra?.setAttribute("content", "#0b0c10");
    return () => {
      raiz.classList.remove("tema-marca");
      raiz.style.removeProperty("--color-acento");
      raiz.style.removeProperty("--color-sobre-acento");
      barra?.setAttribute("content", COLOR_BARRA_NEUTRO);
    };
  }, [color]);
}
