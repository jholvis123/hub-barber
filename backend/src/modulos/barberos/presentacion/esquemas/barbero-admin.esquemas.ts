import { z } from "zod";
import { esquemaParamsBarberoAdmin, textoBorrable } from "../../../../compartido/presentacion/http/esquemas/admin.esquemas.js";
import { TIPOS_FOTO } from "../../dominio/objetos-valor/tipo-foto.js";

export const esquemaNuevoBarbero = z.object({
  nombre: z.string().max(40),
  especialidad: textoBorrable(60),
  whatsapp: textoBorrable(25),
  servicioIds: z.array(z.uuid()).max(100).optional(),
});

export const esquemaCambiosBarbero = esquemaNuevoBarbero.omit({ servicioIds: true }).partial().extend({ activo: z.boolean().optional() });

export const esquemaServiciosBarbero = z.object({ servicioIds: z.array(z.uuid()).max(100) });

export const esquemaParamsFoto = esquemaParamsBarberoAdmin.extend({ tipo: z.enum(TIPOS_FOTO) });
