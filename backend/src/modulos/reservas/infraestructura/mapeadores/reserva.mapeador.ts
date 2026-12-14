import { Dinero } from "../../../../compartido/dominio/objetos-valor/dinero.js";
import { RangoTiempo } from "../../../../compartido/dominio/objetos-valor/rango-tiempo.js";
import { Reserva } from "../../dominio/entidades/reserva.js";
import type { EstadoReserva } from "../../dominio/objetos-valor/estado-reserva.js";

/** Fila de la tabla reservas (con la moneda de su barbería). */
export interface FilaReserva {
  id: string;
  barberiaId: string;
  barberoId: string;
  clienteId: string;
  servicioId: string;
  inicio: Date;
  fin: Date;
  precioCentavos: number;
  estado: EstadoReserva;
  notas: string | null;
  confirmadaEn: Date | null;
  canceladaEn: Date | null;
  moneda: string;
}

export function filaAReserva(fila: FilaReserva): Reserva {
  return Reserva.reconstruir({
    id: fila.id,
    barberiaId: fila.barberiaId,
    barberoId: fila.barberoId,
    clienteId: fila.clienteId,
    servicioId: fila.servicioId,
    horario: RangoTiempo.crear(fila.inicio, fila.fin),
    precio: Dinero.deCentavos(fila.precioCentavos, fila.moneda),
    estado: fila.estado,
    notas: fila.notas,
    confirmadaEn: fila.confirmadaEn,
    canceladaEn: fila.canceladaEn,
  });
}

export function reservaAFila(reserva: Reserva) {
  const p = reserva.aPropiedades();
  return {
    id: p.id,
    barberiaId: p.barberiaId,
    barberoId: p.barberoId,
    clienteId: p.clienteId,
    servicioId: p.servicioId,
    inicio: p.horario.inicio,
    fin: p.horario.fin,
    precioCentavos: p.precio.centavos,
    estado: p.estado,
    notas: p.notas,
    confirmadaEn: p.confirmadaEn,
    canceladaEn: p.canceladaEn,
  };
}
