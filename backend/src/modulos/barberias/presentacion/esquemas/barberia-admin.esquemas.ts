import { z } from "zod";
import { textoBorrable } from "../../../../compartido/presentacion/http/esquemas/admin.esquemas.js";

const esquemaMarca = z.object({
  colorPrimario: z.string().max(7).optional(),
  colorFondo: z.string().max(7).optional(),
  logoTexto: z.string().max(12).optional(),
});

export const esquemaNuevaBarberia = z.object({
  slug: z.string().min(2).max(60),
  nombre: z.string().min(2).max(80),
  direccion: textoBorrable(160),
  zonaHoraria: z.string().max(60).optional(),
  temaId: z.string().max(30).optional(),
  marca: esquemaMarca.optional(),
  pedirServicio: z.boolean().optional(),
  whatsappPhoneNumberId: textoBorrable(40),
  whatsappNumero: textoBorrable(25),
  whatsappDueno: textoBorrable(25),
});

export const esquemaCambiosBarberia = esquemaNuevaBarberia.partial().extend({ activa: z.boolean().optional() });
