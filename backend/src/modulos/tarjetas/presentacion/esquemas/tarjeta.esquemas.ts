import { z } from "zod";

export const esquemaVistaPrevia = z.object({
  tema: z.string().max(40).default("nocturno"),
  color: z.string().max(7).optional(),
});
