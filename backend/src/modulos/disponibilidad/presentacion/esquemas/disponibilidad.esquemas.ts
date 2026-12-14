import { z } from "zod";
import { esquemaSlug } from "../../../../compartido/presentacion/http/esquemas/comunes.esquemas.js";

export const esquemaParamsDisponibilidad = z.object({ slug: esquemaSlug });

export const esquemaQueryDisponibilidad = z.object({
  barberoId: z.uuid("barberoId inválido"),
  servicioId: z.uuid("servicioId inválido"),
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "fecha debe tener formato AAAA-MM-DD"),
});
