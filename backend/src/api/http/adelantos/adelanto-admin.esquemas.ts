import { z } from "zod";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";

export const esquemaAjustesAdelanto = z.object({
  activo: z.boolean(),
  porcentaje: z.number().int(),
  minutosPlazo: z.number().int(),
});

export const esquemaFiltroPagos = z.object({
  filtro: z.enum(["por_verificar", "esperando", "historial"]).default("por_verificar"),
});

export const esquemaParamsPago = esquemaParamsBarberiaAdmin.extend({ pagoId: z.uuid("pagoId inválido") });
export const esquemaRevision = z.object({ aprobado: z.boolean() });
