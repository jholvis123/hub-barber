import type { AccionCita, AgendaAdmin, ClienteDetalle, ClienteResumen, EstadoCita } from "@bar/shared";
import { pedirAdmin } from "../cliente";

export const agendaApi = {
  listar: (barberiaId: string, filtro: { desde: string; hasta: string; barberoId?: string }) => {
    const q = new URLSearchParams({ desde: filtro.desde, hasta: filtro.hasta, ...(filtro.barberoId ? { barberoId: filtro.barberoId } : {}) });
    return pedirAdmin<AgendaAdmin>(`/barberias/${barberiaId}/reservas?${q}`);
  },
  cambiarEstado: (barberiaId: string, reservaId: string, accion: AccionCita) =>
    pedirAdmin<{ id: string; estado: EstadoCita }>(`/barberias/${barberiaId}/reservas/${reservaId}/estado`, { metodo: "POST", cuerpo: { accion } }),
};

export const clientesApi = {
  listar: (barberiaId: string, buscar: string) =>
    pedirAdmin<ClienteResumen[]>(`/barberias/${barberiaId}/clientes${buscar ? `?${new URLSearchParams({ buscar })}` : ""}`),
  obtener: (barberiaId: string, clienteId: string) => pedirAdmin<ClienteDetalle>(`/barberias/${barberiaId}/clientes/${clienteId}`),
};
