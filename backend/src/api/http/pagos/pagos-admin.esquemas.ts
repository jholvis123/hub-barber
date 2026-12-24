import { z } from "zod";
import { METODOS_PAGO_BARBERO, RANGOS_TRABAJO } from "../../../application/pagos/dto/pagos.dto.js";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";

export const esquemaConsultaPagos = z.strictObject({ desde: z.iso.date().optional() });

export const esquemaCerrarPeriodo = z.strictObject({
  desde: z.iso.date(),
  /** { barberoId: días sin permiso } */
  faltas: z.record(z.uuid(), z.number().int().min(0).max(31)).default({}),
});

export const esquemaParamsLiquidacion = esquemaParamsBarberiaAdmin.extend({ liquidacionId: z.uuid("liquidacionId inválido") });

export const esquemaMarcarPagada = z.strictObject({ metodo: z.enum(METODOS_PAGO_BARBERO) });

export const esquemaConsultaTrabajo = z.strictObject({ rango: z.enum(RANGOS_TRABAJO).default("hoy") });
