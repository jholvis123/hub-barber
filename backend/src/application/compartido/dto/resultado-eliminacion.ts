/**
 * Cómo terminó un «Eliminar» del panel.
 * - eliminado: no tenía historial y se borró.
 * - archivado: tenía citas, cobros o pagos; deja de verse en el panel, la web y el bot, pero sus registros se conservan.
 */
export type ResultadoEliminacion = "eliminado" | "archivado";

export interface EliminacionDto {
  resultado: ResultadoEliminacion;
}
