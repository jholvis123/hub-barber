import type { EliminacionAdmin, BarberiaAdmin, CambiosBarberiaAdmin, DatosBarberiaAdmin, EntradaAuditoria } from "@bar/shared";
import { pedirAdmin } from "./cliente";

export const barberiasApi = {
  listar: () => pedirAdmin<BarberiaAdmin[]>("/barberias"),
  obtener: (id: string) => pedirAdmin<BarberiaAdmin>(`/barberias/${id}`),
  crear: (datos: DatosBarberiaAdmin) => pedirAdmin<BarberiaAdmin>("/barberias", { metodo: "POST", cuerpo: datos }),
  actualizar: (id: string, cambios: CambiosBarberiaAdmin) => pedirAdmin<BarberiaAdmin>(`/barberias/${id}`, { metodo: "PATCH", cuerpo: cambios }),
  /** Pide el nombre exacto como confirmación. */
  eliminar: (id: string, confirmacion: string) =>
    pedirAdmin<EliminacionAdmin>(`/barberias/${id}`, { metodo: "DELETE", cuerpo: { confirmacion } }),
  subirFotoEntrada: (id: string, archivo: File) => {
    const formulario = new FormData();
    formulario.append("foto", archivo);
    return pedirAdmin<BarberiaAdmin>(`/barberias/${id}/foto-entrada`, { metodo: "PUT", formulario });
  },
  quitarFotoEntrada: (id: string) => pedirAdmin<BarberiaAdmin>(`/barberias/${id}/foto-entrada`, { metodo: "DELETE" }),
  actividad: (barberiaId?: string) => pedirAdmin<EntradaAuditoria[]>(`/auditoria${barberiaId ? `?barberiaId=${barberiaId}` : ""}`),
};
