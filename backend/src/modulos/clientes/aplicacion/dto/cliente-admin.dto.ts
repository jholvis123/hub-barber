/** Conteo de citas de un cliente por resultado. */
export interface ConteoCitasDto {
  total: number;
  completadas: number;
  noAsistio: number;
  canceladas: number;
  /** Pendientes o confirmadas que todavía no llegan. */
  proximas: number;
}

export interface ClienteResumenDto {
  id: string;
  nombre: string | null;
  telefono: string;
  creadoEn: string;
  citas: ConteoCitasDto;
  /** Inicio de la cita más reciente (pasada o futura). */
  ultimaCita: string | null;
  /** Próxima cita vigente, si tiene. */
  proximaCita: string | null;
}

export interface CitaHistorialDto {
  id: string;
  inicio: string;
  estado: string;
  barbero: string;
  servicio: string;
  precioTexto: string;
}

export interface ClienteDetalleDto extends ClienteResumenDto {
  historial: CitaHistorialDto[];
}
