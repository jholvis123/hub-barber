import { useMemo } from "react";
import { useBarberia } from "../../barberia/contexto-barberia";
import { proximosDias } from "../../utilidades/fechas";

/** Próximos días para el calendario, en la zona horaria de la barbería. */
export function useDias(cantidad = 14) {
  const { zonaHoraria } = useBarberia();
  return useMemo(() => proximosDias(zonaHoraria, cantidad), [zonaHoraria, cantidad]);
}
