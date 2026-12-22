import type { ConsumoIa, LimitesIa, TurnoIa } from "../puertos/consumo-ia.js";
import type { AdaptadorInterpretacion, EntradaInterpretacion, InterpretadorConversacion, MotorConversacion, ProveedorConversacion, ResultadoInterpretacion } from "../puertos/interpretador-conversacion.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";

type Proveedor = { adaptador: AdaptadorInterpretacion; tarifaEntrada: number; tarifaSalida: number };

export function diaConsumoIa(ahora: Date): Date {
  return new Date(`${ahora.toISOString().slice(0, 10)}T00:00:00.000Z`);
}

export class InterpretarConLimites implements InterpretadorConversacion {
  constructor(
    private readonly motor: MotorConversacion,
    private readonly proveedores: Partial<Record<ProveedorConversacion, Proveedor>>,
    private readonly consumo: ConsumoIa,
    private readonly limites: LimitesIa,
    private readonly reloj: Reloj,
  ) {}

  async interpretar(entrada: EntradaInterpretacion, { barberiaId, motor = this.motor }: { barberiaId: string; motor?: MotorConversacion }): Promise<ResultadoInterpretacion> {
    const reglas = { lectura: null, motor: "reglas" } as const;
    if (motor === "reglas") return reglas;
    const proveedor = this.proveedores[motor];
    if (!proveedor) return { ...reglas, fallback: "sin-credencial" };
    try {
      const llamada = proveedor.adaptador.preparar(entrada);
      if (!llamada) return { ...reglas, fallback: "limite" };
      const turno: TurnoIa = { barberiaId, dia: diaConsumoIa(this.reloj.ahora()), proveedor: motor, origen: "simulacion", reservaTokens: llamada.tokensEstimados };
      if (!await this.consumo.reservar(turno, this.limites)) return { ...reglas, fallback: "limite" };
      const resultado = await llamada.ejecutar().catch(() => ({ lectura: null, tokens: null }));
      const { tokens, lectura } = resultado;
      await this.consumo.cerrar(turno, {
        tokens, fallo: !lectura,
        costoMicrousd: tokens ? Math.ceil(tokens.entrada * proveedor.tarifaEntrada + tokens.salida * proveedor.tarifaSalida) : 0,
      });
      if (!lectura) return { ...reglas, fallback: "error-proveedor" };
      return lectura.intencion === "desconocida"
        ? { ...reglas, fallback: "sin-interpretacion" }
        : { lectura, motor };
    } catch {
      // Si no se pudo liquidar el turno, la reserva de tokens queda retenida en el cupo.
      return { ...reglas, fallback: "error-proveedor" };
    }
  }
}
