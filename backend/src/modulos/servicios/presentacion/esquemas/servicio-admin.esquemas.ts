import { z } from "zod";
import { esquemaParamsBarberiaAdmin, textoBorrable } from "../../../../compartido/presentacion/http/esquemas/admin.esquemas.js";

export const esquemaParamsServicioAdmin = esquemaParamsBarberiaAdmin.extend({ servicioId: z.uuid("servicioId inválido") });

export const esquemaNuevoServicio = z.object({
  nombre: z.string().max(60),
  descripcion: textoBorrable(200),
  precio: z.number(),
  duracionMin: z.number().int(),
  asignarATodos: z.boolean().optional(),
});

export const esquemaCambiosServicio = esquemaNuevoServicio.omit({ asignarATodos: true }).partial().extend({ activo: z.boolean().optional() });
