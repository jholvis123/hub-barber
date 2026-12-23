import type { AccesoBarberoPanel, AgendaBarberoPanel } from "@bar/shared";
import { pedirAdmin } from "./cliente";

type RespuestaAcceso = { acceso: AccesoBarberoPanel | null };
type CambioAcceso = { activo: boolean } | { contrasena: string };

export const rutaAccesoBarbero = (barberiaId: string, barberoId: string) =>
  `/barberias/${barberiaId}/barberos/${barberoId}/acceso`;

export const accesoBarberoApi = {
  consultar: (ruta: string) => pedirAdmin<RespuestaAcceso>(ruta),
  crear: (ruta: string, cuerpo: { correo: string; contrasena: string }) =>
    pedirAdmin<RespuestaAcceso>(ruta, { metodo: "POST", cuerpo }),
  actualizar: (ruta: string, cuerpo: CambioAcceso) =>
    pedirAdmin<RespuestaAcceso>(ruta, { metodo: "PATCH", cuerpo }),
  agenda: (dia?: string, vista: "dia" | "semana" = "dia") => {
    const consulta = new URLSearchParams({ ...(dia && { dia }), vista });
    return pedirAdmin<AgendaBarberoPanel>(`/mi-agenda?${consulta}`);
  },
};
