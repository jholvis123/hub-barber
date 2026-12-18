import type { GenerarTarjetaReserva } from "../../../application/tarjetas/casos/generar-tarjeta-reserva.js";
import type { GeneradorTarjetas } from "../../../application/bot-whatsapp/puertos/generador-tarjetas.js";
import type { AvisoReserva } from "../../../application/bot-whatsapp/mensajes/aviso-reserva.js";

/** Conecta la mensajería con el módulo de tarjetas, a través de su caso de uso. */
export class GeneradorTarjetasAdaptador implements GeneradorTarjetas {
  constructor(private readonly generarTarjeta: GenerarTarjetaReserva) {}

  generar({ aviso, temaId, colorPrimario }: { aviso: AvisoReserva; temaId: string; colorPrimario: string | null }) {
    return this.generarTarjeta.ejecutar({
      temaId,
      colorPrimario,
      nombreBarberia: aviso.nombreBarberia,
      direccion: aviso.direccion,
      nombreCliente: aviso.nombreCliente,
      servicio: aviso.servicio,
      barbero: aviso.barbero,
      fechaTexto: aviso.fechaTexto,
      horaTexto: aviso.horaTexto,
      precioTexto: aviso.precioTexto,
      codigo: aviso.reservaId.slice(0, 6),
    });
  }
}
