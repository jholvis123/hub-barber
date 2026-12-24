import type { CitaRapidaRegistrada, DatosCitaRapida, OpcionesCitaRapida } from "@bar/shared";
import { pedirAdmin } from "./cliente";

export const citasRapidasApi = {
  opciones: (barberiaId: string) => pedirAdmin<OpcionesCitaRapida>(`/barberias/${barberiaId}/citas-rapidas/opciones`),
  registrar: (barberiaId: string, datos: DatosCitaRapida) =>
    pedirAdmin<CitaRapidaRegistrada>(`/barberias/${barberiaId}/citas-rapidas`, { metodo: "POST", cuerpo: datos }),
};
