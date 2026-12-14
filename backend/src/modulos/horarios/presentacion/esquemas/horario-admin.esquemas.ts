import { z } from "zod";
import { esquemaParamsBarberoAdmin } from "../../../../compartido/presentacion/http/esquemas/admin.esquemas.js";

export const esquemaHorario = z.object({
  franjas: z
    .array(z.object({ diaSemana: z.number().int(), inicioMin: z.number().int(), finMin: z.number().int() }))
    .max(42),
});

export const esquemaNuevoBloqueo = z.object({
  inicio: z.iso.datetime({ offset: true }).transform((v) => new Date(v)),
  fin: z.iso.datetime({ offset: true }).transform((v) => new Date(v)),
  motivo: z.string().max(120).nullable().optional(),
});

export const esquemaParamsBloqueo = esquemaParamsBarberoAdmin.extend({ bloqueoId: z.uuid("bloqueoId inválido") });
