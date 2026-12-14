import { z } from "zod";

/** Parámetros de ruta comunes del panel. */
export const esquemaParamsBarberiaAdmin = z.object({ barberiaId: z.uuid("barberiaId inválido") });
export const esquemaParamsBarberoAdmin = esquemaParamsBarberiaAdmin.extend({ barberoId: z.uuid("barberoId inválido") });
export const esquemaOrden = z.object({ ids: z.array(z.uuid()).min(1).max(200) });

/** "" o null borran el valor; ausente = no se toca. */
export const textoBorrable = (maximo: number) => z.string().max(maximo).nullable().optional();
