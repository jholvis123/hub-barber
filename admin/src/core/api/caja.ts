import type { CobroRegistrado, DatosCerrarCita, DatosSalidaCaja, VistaCaja } from "@bar/shared";
import { pedirAdmin } from "./cliente";

const base = (barberiaId: string) => `/barberias/${barberiaId}/caja`;

export const cajaApi = {
  ver: (barberiaId: string) => pedirAdmin<VistaCaja>(base(barberiaId)),
  abrir: (barberiaId: string, inicialCentavos: number) =>
    pedirAdmin<VistaCaja>(`${base(barberiaId)}/abrir`, { metodo: "POST", cuerpo: { inicialCentavos } }),
  salida: (barberiaId: string, datos: DatosSalidaCaja) => pedirAdmin<VistaCaja>(`${base(barberiaId)}/salidas`, { metodo: "POST", cuerpo: datos }),
  cerrar: (barberiaId: string, contadoCentavos: number) =>
    pedirAdmin<VistaCaja>(`${base(barberiaId)}/cerrar`, { metodo: "POST", cuerpo: { contadoCentavos } }),
  reabrir: (barberiaId: string) => pedirAdmin<VistaCaja>(`${base(barberiaId)}/reabrir`, { metodo: "POST" }),
  /** Cerrar una cita en un paso: quién atendió, descuento y cómo pagó. */
  cerrarCita: (barberiaId: string, reservaId: string, datos: DatosCerrarCita) =>
    pedirAdmin<CobroRegistrado>(`/barberias/${barberiaId}/reservas/${reservaId}/cobro`, { metodo: "POST", cuerpo: datos }),
};
