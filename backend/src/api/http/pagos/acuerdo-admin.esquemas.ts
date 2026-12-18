import { z } from "zod";
import { MODALIDADES_PAGO } from "../../../domain/barberias/reglas-barberia.js";

const porcentaje = z.number().int().min(0).max(100);

export const esquemaAcuerdo = z.strictObject({
  modalidad: z.enum(MODALIDADES_PAGO),
  sueldoCentavos: z.number().int().min(0).default(0),
  porcentaje: porcentaje.default(0),
  porcentajes: z.record(z.uuid(), porcentaje).default({}),
});
