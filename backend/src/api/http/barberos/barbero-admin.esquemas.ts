import { esquemaAcuerdo } from "../pagos/acuerdo-admin.esquemas.js";
import { z } from "zod";
import { esquemaParamsBarberoAdmin, textoBorrable } from "../compartido/admin.esquemas.js";
import { TIPOS_FOTO } from "../../../domain/barberos/tipo-foto.js";

export const esquemaNuevoBarbero = z.object({
  nombre: z.string().max(40),
  especialidad: textoBorrable(60),
  whatsapp: textoBorrable(25),
  servicioIds: z.array(z.uuid()).max(100).optional(),
  /** Cómo se le paga: obligatorio al agregarlo. */
  acuerdo: esquemaAcuerdo,
});

export const esquemaCambiosBarbero = esquemaNuevoBarbero.omit({ servicioIds: true, acuerdo: true }).partial().extend({ activo: z.boolean().optional() });

export const esquemaServiciosBarbero = z.object({ servicioIds: z.array(z.uuid()).max(100) });

export const esquemaParamsFoto = esquemaParamsBarberoAdmin.extend({ tipo: z.enum(TIPOS_FOTO) });

export const esquemaParamsTrabajo = esquemaParamsBarberoAdmin.extend({ trabajoId: z.uuid("trabajoId inválido") });
