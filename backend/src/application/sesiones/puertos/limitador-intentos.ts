/** Cuenta fallos por clave (ej. "ip|correo") para frenar ataques de fuerza bruta. */
export interface LimitadorIntentos {
  /** Segundos que faltan para poder intentar de nuevo; 0 si no está bloqueado. */
  segundosBloqueo(clave: string): number;
  registrarFallo(clave: string): void;
  limpiar(clave: string): void;
}
