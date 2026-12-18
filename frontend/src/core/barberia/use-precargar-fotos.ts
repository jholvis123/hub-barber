import { useEffect } from "react";
import { useBarberia } from "./contexto-barberia";

/** Precarga las fotos de los barberos. */
export function usePrecargarFotos(tipo: "retrato" | "cuerpo" = "retrato") {
  const { barberos } = useBarberia();
  useEffect(() => {
    barberos
      .map((b) => (tipo === "cuerpo" ? (b.fotoCuerpoUrl ?? b.fotoUrl) : b.fotoUrl))
      .filter((url): url is string => Boolean(url))
      .forEach((url) => {
        const imagen = new Image();
        imagen.decoding = "async";
        imagen.src = url;
      });
  }, [barberos, tipo]);
}
