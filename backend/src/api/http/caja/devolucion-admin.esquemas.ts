import { z } from "zod";

export const esquemaDevolucion = z.strictObject({
  montoCentavos: z.number().int().min(1, "Escribe cuánto se devuelve"),
  culpaBarbero: z.boolean(),
  nota: z.string().max(120).nullable().default(null),
});
