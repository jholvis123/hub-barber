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
    | "reserva-ya-confirmada"
    | "reserva-reprogramada"
    | "no-encontrado"
    | "sin-equipo"
    | "aviso-desactivado"
    | "esperando-adelanto"
    | "error-envio"
    | "reserva-no-confirmada"
    | "invitacion-desactivada"
    | "sin-redes"
    | "fuera-de-ventana"
    | "invitado-hace-poco";
  /** Error no fatal, por ejemplo si la imagen no se pudo generar. */
  detalle?: unknown;
  /** Avisos al equipo: qué pasó con cada destinatario (ej. el barbero sí, el dueño fuera de ventana). */
  destinatarios?: { rol: string; resultado: ResultadoAviso["resultado"] }[];
}
