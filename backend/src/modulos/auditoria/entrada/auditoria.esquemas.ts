import { z } from "zod";

export const esquemaFiltroAuditoria = z.object({
  barberiaId: z.uuid().optional(),
  antesDe: z.iso.datetime({ offset: true }).transform((v) => new Date(v)).optional(),
  limite: z.coerce.number().int().min(1).max(200).optional(),
});
