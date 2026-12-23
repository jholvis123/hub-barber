/** Adelanto de citas con el QR del banco (sin pasarela): el cliente manda el comprobante y el admin lo verifica. */

export interface CuentaCobroAdmin {
  activo: boolean;
  /** 10–100. */
  porcentaje: number;
  /** Minutos que se aparta el horario esperando el comprobante (15–180). */
  minutosPlazo: number;
  qr: { url: string; subidoEn: string; venceEn: string; vigente: boolean; porVencer: boolean } | null;
  /** Con el cobro activo y el QR vigente, las citas nuevas piden adelanto. */
  pideAdelanto: boolean;
  /** Comprobantes que esperan revisión. */
  porVerificar: number;
}

export interface AjustesAdelantoAdmin {
  activo: boolean;
  porcentaje: number;
  minutosPlazo: number;
}

export type EstadoPagoAdelanto = "esperando" | "en_revision" | "aprobado" | "vencido" | "cancelado";
export type FiltroPagosAdelanto = "por_verificar" | "esperando" | "historial";

export interface PagoAdelantoAdmin {
  id: string;
  reservaId: string;
  estado: EstadoPagoAdelanto;
  montoCentavos: number;
  montoTexto: string;
  precioTexto: string;
  cliente: string | null;
  telefono: string;
  servicio: string;
  barbero: string;
  /** "AAAA-MM-DD" y "10:30" en hora local. */
  fecha: string;
  hora: string;
  estadoCita: string;
  comprobanteUrl: string | null;
  comprobanteEn: string | null;
  venceEn: string;
  revisadoEn: string | null;
  rechazos: number;
}

export interface RevisionAdelantoAdmin {
  resultado: "aprobado" | "rechazado" | "ya-resuelto" | "cita-no-vigente";
  /** Solo al aprobar: la cita quedó confirmada. */
  confirmada: boolean;
  pago: PagoAdelantoAdmin;
}
