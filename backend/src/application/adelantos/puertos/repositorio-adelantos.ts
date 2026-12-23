import type { AjustesAdelanto, CuentaCobro, EstadoPagoAdelanto, PagoAdelanto, QrCobro } from "../../../domain/adelantos/adelanto.js";

/** Un adelanto con lo que el admin necesita ver para revisarlo. */
export interface PagoAdelantoDetalle extends PagoAdelanto {
  reserva: { inicio: Date; estado: string; servicio: string; barbero: string; cliente: string | null; telefono: string; precioCentavos: number };
}

export interface RepositorioAdelantos {
  /** Sin fila guardada devuelve los valores por defecto (cobro apagado, sin QR). */
  cuenta(barberiaId: string): Promise<CuentaCobro>;
  guardarAjustes(barberiaId: string, ajustes: AjustesAdelanto): Promise<void>;
  /** null quita el QR. Reinicia el aviso de vencimiento. */
  guardarQr(barberiaId: string, qr: QrCobro | null): Promise<void>;
  marcarAvisoVencimiento(barberiaId: string, en: Date): Promise<void>;

  crearPago(pago: PagoAdelanto): Promise<void>;
  pago(barberiaId: string, id: string): Promise<PagoAdelantoDetalle | null>;
  deReserva(barberiaId: string, reservaId: string): Promise<PagoAdelanto | null>;
  /** El adelanto abierto más reciente de una cita vigente de ese cliente. */
  abiertoDelCliente(barberiaId: string, telefono: string): Promise<PagoAdelantoDetalle | null>;
  /** Cambia el estado solo si sigue en uno de `desde`: dos admins que tocan a la vez no aprueban dos veces. */
  cambiar(barberiaId: string, id: string, desde: readonly EstadoPagoAdelanto[],
    cambios: Partial<Pick<PagoAdelanto, "estado" | "venceEn" | "rechazos" | "comprobanteClave" | "comprobanteEn" | "revisadoEn">> & { revisadoPorId?: string | null }): Promise<boolean>;
  listar(barberiaId: string, estados: readonly EstadoPagoAdelanto[], limite: number): Promise<PagoAdelantoDetalle[]>;
  /** Monto aprobado de la cita (0 si no tiene adelanto verificado). */
  aprobadoDe(barberiaId: string, reservaId: string): Promise<number>;
}
