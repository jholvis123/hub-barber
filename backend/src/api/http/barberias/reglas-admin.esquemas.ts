import { z } from "zod";
import {
  ACCIONES_EQUIPO,
  BASES_COMISION,
  MODALIDADES_PAGO,
  PERIODOS_PAGO,
  SELLOS_MAX,
  SELLOS_MIN,
} from "../../../domain/barberias/reglas-barberia.js";
import { ROLES_EQUIPO } from "../../../domain/sesiones/rol.js";

const interruptores = <T extends readonly string[]>(claves: T) =>
  z.strictObject(Object.fromEntries(claves.map((c) => [c, z.boolean()])) as Record<T[number], z.ZodBoolean>);

/** Las reglas se envían completas: la pantalla siempre tiene todas. */
export const esquemaReglas = z.strictObject({
  pagos: z.strictObject({
    modalidades: interruptores(MODALIDADES_PAGO),
    baseComision: z.enum(BASES_COMISION),
    periodo: z.enum(PERIODOS_PAGO),
    sueldoProporcional: z.boolean(),
    descontarFaltas: z.boolean(),
    cambiosMitadPeriodo: z.boolean(),
  }),
  permisos: z.strictObject(
    Object.fromEntries(ACCIONES_EQUIPO.map((a) => [a, interruptores(ROLES_EQUIPO)])) as Record<
      (typeof ACCIONES_EQUIPO)[number],
      ReturnType<typeof interruptores<typeof ROLES_EQUIPO>>
    >,
  ),
  fidelidad: z.strictObject({
    activa: z.boolean(),
    sellosMeta: z.number().int().min(SELLOS_MIN).max(SELLOS_MAX),
    premio: z.string().trim().min(3).max(60),
    enviarWhatsapp: z.boolean(),
    sellosVencen: z.boolean(),
  }),
});
