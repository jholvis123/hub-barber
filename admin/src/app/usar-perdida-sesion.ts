import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { escucharPerdidaSesion } from "../core/api/cliente";
import { claves } from "../core/consultas/claves";
import { avisar } from "../ui/avisos/avisos";

/** Si la sesión vence mientras se usa el panel, se vuelve a la entrada conservando a dónde iba. */
export function usePerdidaSesion() {
  const cliente = useQueryClient();
  useEffect(() => {
    escucharPerdidaSesion(() => {
      cliente.clear();
      cliente.setQueryData(claves.sesion, null);
      avisar("Tu sesión terminó. Vuelve a entrar.", "info");
    });
  }, [cliente]);
}
