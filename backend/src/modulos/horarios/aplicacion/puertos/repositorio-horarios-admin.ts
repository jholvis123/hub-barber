import type { FranjaSemanal } from "../../dominio/objetos-valor/horario-semanal.js";

export interface BloqueoLeido {
  id: string;
  inicio: Date;
  fin: Date;
  motivo: string | null;
}

export interface RepositorioHorariosAdmin {
  barberoExiste(barberiaId: string, barberoId: string): Promise<boolean>;
  horario(barberoId: string): Promise<FranjaSemanal[]>;
  /** Borra el horario anterior y guarda el nuevo, todo junto. */
  reemplazarHorario(barberoId: string, franjas: FranjaSemanal[]): Promise<void>;
  /** Bloqueos que terminan después de `desde`. */
  bloqueos(barberoId: string, desde: Date): Promise<BloqueoLeido[]>;
  crearBloqueo(barberoId: string, datos: Omit<BloqueoLeido, "id">): Promise<string>;
  /** false si no existe o es de otro barbero. */
  eliminarBloqueo(barberoId: string, bloqueoId: string): Promise<boolean>;
  reservasActivasEntre(barberoId: string, inicio: Date, fin: Date): Promise<number>;
}
