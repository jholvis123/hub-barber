import { z } from "zod";
import { esquemaParamsBarberiaAdmin, textoBorrable } from "../compartido/admin.esquemas.js";

export const esquemaParamsServicioAdmin = esquemaParamsBarberiaAdmin.extend({ servicioId: z.uuid("servicioId inválido") });

export const esquemaNuevoServicio = z.object({
  nombre: z.string().max(60),
  descripcion: textoBorrable(200),
  precio: z.number(),
  duracionMin: z.number().int(),
  comisionPorcentaje: z.number().int().min(0).max(100).nullable().optional(),
  asignarATodos: z.boolean().optional(),
});

export const esquemaCambiosServicio = esquemaNuevoServicio.omit({ asignarATodos: true }).partial().extend({ activo: z.boolean().optional() });

/** Segundo de inicio del video (?inicio=2.5). */
export const esquemaConsultaMedia = z.object({ inicio: z.coerce.number().min(0).max(36000).optional() });
