import { z } from "zod";
import { esquemaSlug } from "../compartido/comunes.esquemas.js";
import { ESTADOS_LLEGADA } from "../../../domain/reservas/llegada.js";

export const esquemaParamsBarberia = z.object({ slug: esquemaSlug });

export const esquemaParamsReserva = z.object({
  slug: esquemaSlug,
  id: z.uuid("id de reserva inválido"),
});

/** Los enlaces firmados son texto URL-safe; el límite evita cuerpos gigantes. */
const esquemaToken = z.string().min(20).max(2000);

/** El token va en el cuerpo (no en la URL): las URLs quedan en los logs y tienen límite de largo. */
export const esquemaCuerpoInvitacion = z.object({ token: esquemaToken });

export const esquemaCuerpoNuevaReserva = z.object({
  barberoId: z.uuid("barberoId inválido"),
  servicioId: z.uuid("servicioId inválido"),
  /** Instante ISO con zona, tal como vino en la disponibilidad: "2026-12-15T13:00:00.000Z". */
  inicio: z.iso.datetime({ offset: true, message: "inicio debe ser una fecha ISO" }).transform((v) => new Date(v)),
  cliente: z.object({
    telefono: z.string().min(6).max(25),
    nombre: z.string().trim().max(80).optional(),
  }),
  notas: z.string().trim().max(500).optional(),
  /** Enlace de invitación que envió el bot de WhatsApp (opcional). */
  invitacion: esquemaToken.optional(),
});

export const esquemaCuerpoGestion = z.object({ token: esquemaToken });

export const esquemaCuerpoLlegada = esquemaCuerpoGestion.extend({ estado: z.enum(ESTADOS_LLEGADA) });
