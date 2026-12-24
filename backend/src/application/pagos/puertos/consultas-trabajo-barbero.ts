import type { CitaPorAtender, ServicioHecho } from "../../../domain/pagos/trabajo-barbero.js";

/** Lo que hizo un barbero en un rango: sus cobros, sus citas sin atender y cuántos clientes no vinieron. */
export interface ConsultasTrabajoBarbero {
  trabajo(barberiaId: string, barberoId: string, desde: Date, hasta: Date): Promise<{
    hechos: ServicioHecho[];
    porAtender: CitaPorAtender[];
    noVinieron: number;
  }>;
}
