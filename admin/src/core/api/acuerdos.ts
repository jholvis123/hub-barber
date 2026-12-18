import type { AcuerdoPagoDatos, AcuerdosBarbero } from "@bar/shared";
import { pedirAdmin } from "./cliente";

const ruta = (barberiaId: string, barberoId: string) => `/barberias/${barberiaId}/barberos/${barberoId}/acuerdo`;

export const acuerdosApi = {
  obtener: (barberiaId: string, barberoId: string) => pedirAdmin<AcuerdosBarbero>(ruta(barberiaId, barberoId)),
  guardar: (barberiaId: string, barberoId: string, acuerdo: AcuerdoPagoDatos) =>
    pedirAdmin<AcuerdosBarbero>(ruta(barberiaId, barberoId), { metodo: "PUT", cuerpo: acuerdo }),
};
