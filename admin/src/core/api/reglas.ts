import type { ReglasBarberia } from "@bar/shared";
import { pedirAdmin } from "./cliente";

export const reglasApi = {
  obtener: (barberiaId: string) => pedirAdmin<ReglasBarberia>(`/barberias/${barberiaId}/reglas`),
  guardar: (barberiaId: string, reglas: ReglasBarberia) =>
    pedirAdmin<ReglasBarberia>(`/barberias/${barberiaId}/reglas`, { metodo: "PUT", cuerpo: reglas }),
};
