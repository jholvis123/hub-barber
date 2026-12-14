import type { CambiosServicioAdmin, DatosServicioAdmin, ServicioAdmin } from "@bar/shared";
import { pedirAdmin } from "../cliente";

const base = (barberiaId: string) => `/barberias/${barberiaId}/servicios`;

export const serviciosApi = {
  listar: (barberiaId: string) => pedirAdmin<ServicioAdmin[]>(base(barberiaId)),
  crear: (barberiaId: string, datos: DatosServicioAdmin) => pedirAdmin<ServicioAdmin>(base(barberiaId), { metodo: "POST", cuerpo: datos }),
  actualizar: (barberiaId: string, servicioId: string, cambios: CambiosServicioAdmin) =>
    pedirAdmin<ServicioAdmin>(`${base(barberiaId)}/${servicioId}`, { metodo: "PATCH", cuerpo: cambios }),
  ordenar: (barberiaId: string, ids: string[]) => pedirAdmin<ServicioAdmin[]>(`${base(barberiaId)}/orden`, { metodo: "PUT", cuerpo: { ids } }),
};
