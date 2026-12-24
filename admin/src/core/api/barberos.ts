import type { EliminacionAdmin,
  BarberoAdmin,
  BloqueoAdmin,
  BloqueoCreadoAdmin,
  CambiosBarberoAdmin,
  DatosBarberoAdmin,
  FranjaHorario,
  TipoFotoBarbero,
  TrabajoPublico,
} from "@bar/shared";
import { pedirAdmin } from "./cliente";

const base = (barberiaId: string) => `/barberias/${barberiaId}/barberos`;

export const barberosApi = {
  listar: (barberiaId: string) => pedirAdmin<BarberoAdmin[]>(base(barberiaId)),
  obtener: (barberiaId: string, barberoId: string) => pedirAdmin<BarberoAdmin>(`${base(barberiaId)}/${barberoId}`),
  crear: (barberiaId: string, datos: DatosBarberoAdmin) => pedirAdmin<BarberoAdmin>(base(barberiaId), { metodo: "POST", cuerpo: datos }),
  actualizar: (barberiaId: string, barberoId: string, cambios: CambiosBarberoAdmin) =>
    pedirAdmin<BarberoAdmin>(`${base(barberiaId)}/${barberoId}`, { metodo: "PATCH", cuerpo: cambios }),
  eliminar: (barberiaId: string, barberoId: string) =>
    pedirAdmin<EliminacionAdmin>(`${base(barberiaId)}/${barberoId}`, { metodo: "DELETE" }),
  ordenar: (barberiaId: string, ids: string[]) => pedirAdmin<BarberoAdmin[]>(`${base(barberiaId)}/orden`, { metodo: "PUT", cuerpo: { ids } }),
  asignarServicios: (barberiaId: string, barberoId: string, servicioIds: string[]) =>
    pedirAdmin<BarberoAdmin>(`${base(barberiaId)}/${barberoId}/servicios`, { metodo: "PUT", cuerpo: { servicioIds } }),
  subirFoto: (barberiaId: string, barberoId: string, tipo: TipoFotoBarbero, archivo: File) => {
    const formulario = new FormData();
    formulario.append("foto", archivo);
    return pedirAdmin<BarberoAdmin>(`${base(barberiaId)}/${barberoId}/fotos/${tipo}`, { metodo: "PUT", formulario });
  },
  quitarFoto: (barberiaId: string, barberoId: string, tipo: TipoFotoBarbero) =>
    pedirAdmin<BarberoAdmin>(`${base(barberiaId)}/${barberoId}/fotos/${tipo}`, { metodo: "DELETE" }),
  trabajos: (barberiaId: string, barberoId: string) => pedirAdmin<TrabajoPublico[]>(`${base(barberiaId)}/${barberoId}/trabajos`),
  subirTrabajo: (barberiaId: string, barberoId: string, archivo: File, titulo: string) => {
    const formulario = new FormData();
    if (titulo.trim()) formulario.append("titulo", titulo.trim());
    formulario.append("foto", archivo);
    return pedirAdmin<TrabajoPublico[]>(`${base(barberiaId)}/${barberoId}/trabajos`, { metodo: "POST", formulario });
  },
  quitarTrabajo: (barberiaId: string, barberoId: string, trabajoId: string) =>
    pedirAdmin<TrabajoPublico[]>(`${base(barberiaId)}/${barberoId}/trabajos/${trabajoId}`, { metodo: "DELETE" }),
  ordenarTrabajos: (barberiaId: string, barberoId: string, ids: string[]) =>
    pedirAdmin<TrabajoPublico[]>(`${base(barberiaId)}/${barberoId}/trabajos/orden`, { metodo: "PUT", cuerpo: { ids } }),
  horario: (barberiaId: string, barberoId: string) => pedirAdmin<{ franjas: FranjaHorario[] }>(`${base(barberiaId)}/${barberoId}/horario`),
  guardarHorario: (barberiaId: string, barberoId: string, franjas: FranjaHorario[]) =>
    pedirAdmin<{ franjas: FranjaHorario[] }>(`${base(barberiaId)}/${barberoId}/horario`, { metodo: "PUT", cuerpo: { franjas } }),
  bloqueos: (barberiaId: string, barberoId: string) => pedirAdmin<BloqueoAdmin[]>(`${base(barberiaId)}/${barberoId}/bloqueos`),
  crearBloqueo: (barberiaId: string, barberoId: string, datos: { inicio: string; fin: string; motivo?: string | null }) =>
    pedirAdmin<BloqueoCreadoAdmin>(`${base(barberiaId)}/${barberoId}/bloqueos`, { metodo: "POST", cuerpo: datos }),
  eliminarBloqueo: (barberiaId: string, barberoId: string, bloqueoId: string) =>
    pedirAdmin<void>(`${base(barberiaId)}/${barberoId}/bloqueos/${bloqueoId}`, { metodo: "DELETE" }),
};
