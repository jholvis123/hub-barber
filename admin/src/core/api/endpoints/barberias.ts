import type { BarberiaAdmin, CambiosBarberiaAdmin, DatosBarberiaAdmin, EntradaAuditoria } from "@bar/shared";
import { pedirAdmin } from "../cliente";

export const barberiasApi = {
  listar: () => pedirAdmin<BarberiaAdmin[]>("/barberias"),
  obtener: (id: string) => pedirAdmin<BarberiaAdmin>(`/barberias/${id}`),
  crear: (datos: DatosBarberiaAdmin) => pedirAdmin<BarberiaAdmin>("/barberias", { metodo: "POST", cuerpo: datos }),
  actualizar: (id: string, cambios: CambiosBarberiaAdmin) => pedirAdmin<BarberiaAdmin>(`/barberias/${id}`, { metodo: "PATCH", cuerpo: cambios }),
  actividad: (barberiaId?: string) => pedirAdmin<EntradaAuditoria[]>(`/auditoria${barberiaId ? `?barberiaId=${barberiaId}` : ""}`),
};
