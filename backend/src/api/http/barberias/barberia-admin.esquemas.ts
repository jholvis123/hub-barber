import { ESTILOS_BARBEROS } from "../../../domain/barberos/estilo-barberos.js";
import { z } from "zod";
import { ESTILOS_SERVICIOS } from "../../../domain/servicios/media-servicio.js";
import { textoBorrable } from "../compartido/admin.esquemas.js";

const esquemaUbicacion = z.object({ lat: z.number(), lng: z.number() });

const esquemaMarca = z.object({
  colorPrimario: z.string().max(7).optional(),
  colorFondo: z.string().max(7).optional(),
  logoTexto: z.string().max(12).optional(),
});

export const esquemaNuevaBarberia = z.object({
  slug: z.string().min(2).max(60),
  nombre: z.string().min(2).max(80),
  direccion: textoBorrable(160),
  referencias: textoBorrable(300),
  ubicacion: esquemaUbicacion.nullable().optional(),
  zonaHoraria: z.string().max(60).optional(),
  temaId: z.string().max(30).optional(),
  marca: esquemaMarca.optional(),
  pedirServicio: z.boolean().optional(),
  estiloServicios: z.enum(ESTILOS_SERVICIOS).optional(),
  estiloBarberos: z.enum(ESTILOS_BARBEROS).optional(),
  whatsappPhoneNumberId: textoBorrable(40),
  whatsappNumero: textoBorrable(25),
  whatsappDueno: textoBorrable(25),
});

export const esquemaCambiosBarberia = esquemaNuevaBarberia.partial().extend({ activa: z.boolean().optional() });

/** Datos editoriales y de reserva que puede cambiar el dueño. */
export const esquemaCambiosBarberiaDueno = esquemaNuevaBarberia
  .pick({ nombre: true, direccion: true, referencias: true, ubicacion: true, marca: true, pedirServicio: true })
  .partial()
  .strict();
