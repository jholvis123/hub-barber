/** Qué pasó con un aviso: se registra en el log para saber por qué algo se envió o no. */
export interface ResultadoAviso {
  resultado:
    | "enviado"
    | "enviado-sin-imagen"
    | "plantilla-enviada"
    | "sin-numero-whatsapp"
    | "cliente-nunca-escribio"
    | "fuera-de-ventana-sin-plantilla"
    | "reserva-no-vigente"
    | "reserva-reprogramada"
    | "no-encontrado";
  /** Error no fatal, por ejemplo si la imagen no se pudo generar. */
  detalle?: unknown;
}
