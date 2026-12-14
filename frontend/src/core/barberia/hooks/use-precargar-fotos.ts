import { useEffect } from "react";
import { useBarberia } from "../contexto/contexto-barberia";

/**
 * Descarga en segundo plano las fotos de todos los barberos,
 * para que al pasar de uno a otro aparezcan al instante.
 */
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
