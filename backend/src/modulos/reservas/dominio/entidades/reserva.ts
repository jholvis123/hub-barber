import { ErrorReglaNegocio } from "../../../../compartido/dominio/errores/error-dominio.js";
import type { Dinero } from "../../../../compartido/dominio/objetos-valor/dinero.js";
import type { RangoTiempo } from "../../../../compartido/dominio/objetos-valor/rango-tiempo.js";
import { ESTADOS_QUE_OCUPAN_AGENDA, type EstadoReserva } from "../objetos-valor/estado-reserva.js";

export interface PropiedadesReserva {
  id: string;
  barberiaId: string;
  barberoId: string;
  clienteId: string;
  servicioId: string;
  horario: RangoTiempo;
  /** Precio congelado al reservar: si luego cambia el precio del servicio, la reserva no cambia. */
  precio: Dinero;
  estado: EstadoReserva;
  notas: string | null;
  confirmadaEn: Date | null;
  canceladaEn: Date | null;
}

export type DatosNuevaReserva = Omit<PropiedadesReserva, "estado" | "confirmadaEn" | "canceladaEn" | "notas"> & {
  notas?: string | null;
};

/**
 * Reserva de un cliente con un barbero.
 *
 * Ciclo de vida:
 *   PENDIENTE ──confirmar──► CONFIRMADA ──completar──► COMPLETADA
 *       │                        │  └──marcarNoAsistio──► NO_ASISTIO
 *       └────────cancelar────────┴──► CANCELADA
 *
 * Completar y no-asistió también valen desde PENDIENTE: muchos clientes no tocan "Confirmar"
 * y la barbería igual debe poder anotar si vinieron.
 */
export class Reserva {
  private constructor(private props: PropiedadesReserva) {}

  /** Crea una reserva nueva. No se puede reservar en el pasado. */
  static crear(datos: DatosNuevaReserva, ahora: Date): Reserva {
    if (datos.horario.empiezaAntesDe(ahora)) {
      throw new ErrorReglaNegocio("No se puede reservar un horario que ya pasó");
    }
    return new Reserva({
      ...datos,
      notas: datos.notas ?? null,
      estado: "PENDIENTE",
      confirmadaEn: null,
      canceladaEn: null,
    });
  }

  /** Reconstruye una reserva existente (desde la base de datos) sin aplicar reglas de creación. */
  static reconstruir(props: PropiedadesReserva): Reserva {
    return new Reserva({ ...props });
  }

  confirmar(ahora: Date): void {
    if (this.props.estado === "CONFIRMADA") return; // idempotente: el cliente puede tocar el botón dos veces
    if (this.props.estado !== "PENDIENTE") {
      throw new ErrorReglaNegocio(`No se puede confirmar una reserva ${this.props.estado.toLowerCase()}`);
    }
    if (this.props.horario.empiezaAntesDe(ahora)) {
      throw new ErrorReglaNegocio("No se puede confirmar una reserva cuyo horario ya pasó");
    }
    this.props.estado = "CONFIRMADA";
    this.props.confirmadaEn = ahora;
  }

  cancelar(ahora: Date): void {
    if (this.props.estado === "CANCELADA") return;
    if (!this.ocupaAgenda) {
      throw new ErrorReglaNegocio(`No se puede cancelar una reserva ${this.props.estado.toLowerCase()}`);
    }
    if (this.props.horario.empiezaAntesDe(ahora)) {
      throw new ErrorReglaNegocio("No se puede cancelar una reserva que ya empezó");
    }
    this.props.estado = "CANCELADA";
    this.props.canceladaEn = ahora;
  }

  /** Cambia el horario. El caso de uso debe comprobar antes que el nuevo horario esté libre. */
  reprogramar(nuevoHorario: RangoTiempo, ahora: Date): void {
    if (!this.ocupaAgenda) {
      throw new ErrorReglaNegocio(`No se puede mover una reserva ${this.props.estado.toLowerCase()}`);
    }
    if (this.props.horario.empiezaAntesDe(ahora)) {
      throw new ErrorReglaNegocio("No se puede mover una reserva que ya empezó");
    }
    if (nuevoHorario.empiezaAntesDe(ahora)) {
      throw new ErrorReglaNegocio("El nuevo horario ya pasó");
    }
    this.props.horario = nuevoHorario;
  }

  completar(ahora: Date): void {
    this.exigirVigenteYEmpezada(ahora, "completar");
    this.props.estado = "COMPLETADA";
  }

  marcarNoAsistio(ahora: Date): void {
    this.exigirVigenteYEmpezada(ahora, "marcar como no asistida");
    this.props.estado = "NO_ASISTIO";
  }

  private exigirVigenteYEmpezada(ahora: Date, accion: string): void {
    if (!this.ocupaAgenda) {
      throw new ErrorReglaNegocio(`No se puede ${accion} una reserva ${this.props.estado.toLowerCase().replace("_", " ")}`);
    }
    if (!this.props.horario.empiezaAntesDe(ahora)) {
      throw new ErrorReglaNegocio(`No se puede ${accion} una reserva que todavía no empezó`);
    }
  }

  /** true si la reserva sigue bloqueando el horario del barbero. */
  get ocupaAgenda(): boolean {
    return ESTADOS_QUE_OCUPAN_AGENDA.includes(this.props.estado);
  }

  get id() { return this.props.id; }
  get barberiaId() { return this.props.barberiaId; }
  get barberoId() { return this.props.barberoId; }
  get clienteId() { return this.props.clienteId; }
  get servicioId() { return this.props.servicioId; }
  get horario() { return this.props.horario; }
  get precio() { return this.props.precio; }
  get estado() { return this.props.estado; }
  get notas() { return this.props.notas; }
  get confirmadaEn() { return this.props.confirmadaEn; }
  get canceladaEn() { return this.props.canceladaEn; }

  /** Copia de las propiedades, para que la infraestructura la guarde. */
  aPropiedades(): PropiedadesReserva {
    return { ...this.props };
  }
}
