import { z } from "zod";
import { MOTIVOS_SALIDA_MANUAL } from "../../../domain/caja/caja.js";
import { METODOS_COBRO, QUIENES_DESCUENTAN } from "../../../domain/pagos/comision.js";
import { esquemaParamsBarberiaAdmin } from "../compartido/admin.esquemas.js";

const centavos = z.number().int().min(0);

export const esquemaParamsCobro = esquemaParamsBarberiaAdmin.extend({ reservaId: z.uuid("reservaId inválido") });

export const esquemaCerrarCita = z.strictObject({
  barberoId: z.uuid("Elige quién atendió"),
  metodo: z.enum(METODOS_COBRO),
  descuentoCentavos: centavos.default(0),
  descuentoPor: z.enum(QUIENES_DESCUENTAN).nullable().default(null),
  /** Usa el premio de la tarjeta de sellos: la cita sale gratis. */
  usarPremio: z.boolean().default(false),
});

export const esquemaCitaRapida = z.strictObject({
  servicioId: z.uuid("Elige el servicio"),
  barberoId: z.uuid("Elige quién atendió"),
  montoCentavos: z.number().int().min(1, "Escribe cuánto pagó el cliente"),
});

export const esquemaAbrirCaja = z.strictObject({ inicialCentavos: centavos });

export const esquemaSalida = z.strictObject({
  motivo: z.enum(MOTIVOS_SALIDA_MANUAL),
  barberoId: z.uuid().nullable().default(null),
  montoCentavos: centavos,
  nota: z.string().max(120).nullable().default(null),
});

export const esquemaCerrarCaja = z.strictObject({ contadoCentavos: centavos });
