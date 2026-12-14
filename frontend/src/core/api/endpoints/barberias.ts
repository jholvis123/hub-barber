import type {
  BarberiaPublica,
  InvitacionPublica,
  ReservaPublica,
  RespuestaDisponibilidad,
  SolicitudNuevaReserva,
} from "@bar/shared";
import { pedir } from "../cliente/cliente-http";

const ruta = (slug: string) => `/barberias/${encodeURIComponent(slug)}`;

export function obtenerBarberia(slug: string) {
  return pedir<BarberiaPublica>(ruta(slug));
}

export function consultarDisponibilidad(
  slug: string,
  parametros: { barberoId: string; servicioId: string; fecha: string },
) {
  const query = new URLSearchParams(parametros).toString();
  return pedir<RespuestaDisponibilidad>(`${ruta(slug)}/disponibilidad?${query}`);
}

/** Lee el enlace que envió el bot (falla con 403 si venció). */
export function obtenerInvitacion(slug: string, token: string) {
  return pedir<InvitacionPublica>(`${ruta(slug)}/invitacion`, { metodo: "POST", cuerpo: { token } });
}

export function crearReserva(slug: string, solicitud: SolicitudNuevaReserva) {
  return pedir<ReservaPublica>(`${ruta(slug)}/reservas`, { metodo: "POST", cuerpo: solicitud });
}
