import type { DatosCerrarPeriodo, DatosDevolucion, DevolucionRegistrada, MetodoPagoBarbero, MiTrabajo, MisPagos, PagosEquipo, RangoTrabajo } from "@bar/shared";
import { pedirAdmin } from "./cliente";

const base = (barberiaId: string) => `/barberias/${barberiaId}/pagos`;

export const pagosApi = {
  /** El periodo abierto, o uno cerrado si se pasa su primer día. */
  equipo: (barberiaId: string, desde?: string) => pedirAdmin<PagosEquipo>(`${base(barberiaId)}${desde ? `?desde=${desde}` : ""}`),
  cerrar: (barberiaId: string, datos: DatosCerrarPeriodo) => pedirAdmin<PagosEquipo>(`${base(barberiaId)}/cerrar`, { metodo: "POST", cuerpo: datos }),
  pagada: (barberiaId: string, liquidacionId: string, metodo: MetodoPagoBarbero) =>
    pedirAdmin<void>(`${base(barberiaId)}/${liquidacionId}/pagada`, { metodo: "POST", cuerpo: { metodo } }),
  misPagos: () => pedirAdmin<MisPagos>("/mis-pagos"),
  miTrabajo: (rango: RangoTrabajo) => pedirAdmin<MiTrabajo>(`/mi-trabajo?rango=${rango}`),
  devolver: (barberiaId: string, reservaId: string, datos: DatosDevolucion) =>
    pedirAdmin<DevolucionRegistrada>(`/barberias/${barberiaId}/reservas/${reservaId}/devolucion`, { metodo: "POST", cuerpo: datos }),
};
