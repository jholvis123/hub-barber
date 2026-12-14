import type { FranjaSemanal } from "../../dominio/objetos-valor/horario-semanal.js";

export type FranjaDto = FranjaSemanal;

export interface BloqueoDto {
  id: string;
  inicio: string;
  fin: string;
  motivo: string | null;
}

export interface BloqueoCreadoDto extends BloqueoDto {
  /** Citas pendientes o confirmadas dentro del bloqueo: hay que avisar a esos clientes. */
  reservasAfectadas: number;
}
