import { z } from "zod";
import { esquemaParamsBarberiaAdmin } from "../../../../compartido/presentacion/http/esquemas/admin.esquemas.js";
import { ACCIONES_CITA } from "../../aplicacion/dto/agenda-admin.dto.js";

export const esquemaFiltroAgenda = z.object({
  desde: z.iso.datetime({ offset: true }).transform((v) => new Date(v)),
  hasta: z.iso.datetime({ offset: true }).transform((v) => new Date(v)),
  barberoId: z.uuid().optional(),
});

export const esquemaParamsCita = esquemaParamsBarberiaAdmin.extend({ reservaId: z.uuid("reservaId inválido") });

export const esquemaAccionCita = z.object({ accion: z.enum(ACCIONES_CITA) });
