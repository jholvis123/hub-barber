import type { EliminacionAdmin, CambiosServicioAdmin, DatosServicioAdmin, ServicioAdmin } from "@bar/shared";
import { pedirAdmin } from "./cliente";

const base = (barberiaId: string) => `/barberias/${barberiaId}/servicios`;

export const serviciosApi = {
  listar: (barberiaId: string) => pedirAdmin<ServicioAdmin[]>(base(barberiaId)),
  crear: (barberiaId: string, datos: DatosServicioAdmin) => pedirAdmin<ServicioAdmin>(base(barberiaId), { metodo: "POST", cuerpo: datos }),
  actualizar: (barberiaId: string, servicioId: string, cambios: CambiosServicioAdmin) =>
    pedirAdmin<ServicioAdmin>(`${base(barberiaId)}/${servicioId}`, { metodo: "PATCH", cuerpo: cambios }),
  /** Foto o video; inicio = segundo desde el que se toman los 5 s del video. */
  subirMedia: (barberiaId: string, servicioId: string, archivo: File, inicio = 0) => {
    const formulario = new FormData();
    formulario.append("archivo", archivo);
    return pedirAdmin<ServicioAdmin>(`${base(barberiaId)}/${servicioId}/media?inicio=${inicio.toFixed(2)}`, { metodo: "PUT", formulario });
  },
  eliminar: (barberiaId: string, servicioId: string) => pedirAdmin<EliminacionAdmin>(`${base(barberiaId)}/${servicioId}`, { metodo: "DELETE" }),
  quitarMedia: (barberiaId: string, servicioId: string) => pedirAdmin<ServicioAdmin>(`${base(barberiaId)}/${servicioId}/media`, { metodo: "DELETE" }),
  ordenar: (barberiaId: string, ids: string[]) => pedirAdmin<ServicioAdmin[]>(`${base(barberiaId)}/orden`, { metodo: "PUT", cuerpo: { ids } }),
};
