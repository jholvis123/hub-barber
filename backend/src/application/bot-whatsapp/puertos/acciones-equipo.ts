/** Lo que el barbero o el dueño puede hacer con una cita tocando un botón del aviso de WhatsApp. */
export interface AccionesEquipo {
  /** Lanza ErrorReglaNegocio si la cita ya no admite el cambio (ya empezó, ya está cancelada…). */
  cambiar(barberiaId: string, reservaId: string, accion: "confirmar" | "cancelar", quien: { rol: "barbero" | "dueno" }): Promise<void>;
}
