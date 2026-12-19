import { etiquetaHora, minutoLocal } from "../../../domain/compartido/zona-horaria.js";
import { fechaParaMensaje, type AvisoReserva } from "../mensajes/aviso-reserva.js";
import type { BarberiaMensajeria } from "../puertos/directorio-barberias.js";
import type { ReservaParaAviso } from "../puertos/reservas-cliente.js";

export function armarAviso(barberia: BarberiaMensajeria, reserva: ReservaParaAviso): AvisoReserva {
  return {
    reservaId: reserva.id,
    nombreCliente: reserva.nombreCliente,
    nombreBarberia: barberia.nombre,
    direccion: barberia.direccion,
    servicio: reserva.servicio,
    barbero: reserva.barbero,
    fechaTexto: fechaParaMensaje(reserva.inicio, barberia.zonaHoraria),
    horaTexto: etiquetaHora(minutoLocal(reserva.inicio, barberia.zonaHoraria)),
    precioTexto: reserva.precioTexto,
    ...(reserva.duracionMin === undefined ? {} : { duracionMin: reserva.duracionMin }),
  };
}

/** Una reserva sigue en pie (vale la pena avisar) mientras esté pendiente o confirmada. */
export function reservaVigente(reserva: ReservaParaAviso): boolean {
  return reserva.estado === "PENDIENTE" || reserva.estado === "CONFIRMADA";
}

/** Enlace a la web de reservas con la invitación firmada. */
export function enlaceReserva(urlFrontend: string, slug: string, token: string): string {
  return `${urlFrontend.replace(/\/+$/, "")}/${slug}?t=${encodeURIComponent(token)}`;
}
