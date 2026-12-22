export type EstadoConsulta = "abierta" | "respondida" | "persona";

export interface ConsultaEquipo {
  id: string;
  barberiaId: string;
  numero: number;
  phoneNumberId: string;
  cliente: string;
  nombreCliente: string | null;
  pregunta: string;
  dueno: string;
  waAviso: string | null;
  estado: EstadoConsulta;
  respuesta: string | null;
  demoraAvisadaEn: Date | null;
  respondidaEn: Date | null;
  creadaEn: Date;
}

export interface NuevaConsulta {
  barberiaId: string;
  phoneNumberId: string;
  cliente: string;
  nombreCliente: string | null;
  pregunta: string;
  dueno: string;
}

/** Preguntas de clientes que el bot pasó al dueño. */
export interface RepositorioConsultas {
  /** Crea la consulta con el siguiente número de la barbería. */
  crear(datos: NuevaConsulta, ahora: Date): Promise<ConsultaEquipo>;
  /** Anota el id de Meta del aviso al dueño (para reconocer su respuesta citándolo). */
  anotarAviso(id: string, waAviso: string): Promise<void>;
  porId(barberiaId: string, id: string): Promise<ConsultaEquipo | null>;
  porAviso(barberiaId: string, waAviso: string): Promise<ConsultaEquipo | null>;
  /** Consultas del cliente creadas desde esa fecha que siguen abiertas. */
  abiertasDe(barberiaId: string, cliente: string, desde: Date): Promise<number>;
  /** Pasa de «abierta» a respondida o persona; false si alguien ya la cerró. */
  cerrar(id: string, estado: Exclude<EstadoConsulta, "abierta">, respuesta: string | null, ahora: Date): Promise<boolean>;
  /** Marca que el cliente ya recibió el «el equipo está ocupado»; false si no seguía abierta o ya se avisó. */
  marcarDemora(id: string, ahora: Date): Promise<boolean>;
  borrar(id: string): Promise<void>;
}
