import type { DatosDuenoAdmin, DuenoAdmin } from "@bar/shared";
import { pedirAdmin } from "./cliente";

export const duenosApi = {
  listar: (barberiaId: string) => pedirAdmin<DuenoAdmin[]>(`/barberias/${barberiaId}/duenos`),
  crear: (barberiaId: string, datos: DatosDuenoAdmin) =>
    pedirAdmin<DuenoAdmin>(`/barberias/${barberiaId}/duenos`, { metodo: "POST", cuerpo: datos }),
  cambiarActivo: (barberiaId: string, duenoId: string, activo: boolean) =>
    pedirAdmin<void>(`/barberias/${barberiaId}/duenos/${duenoId}`, { metodo: "PATCH", cuerpo: { activo } }),
  eliminar: (barberiaId: string, duenoId: string) => pedirAdmin<void>(`/barberias/${barberiaId}/duenos/${duenoId}`, { metodo: "DELETE" }),
};
