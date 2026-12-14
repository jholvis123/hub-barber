import type { HorarioDisponible, ReservaPublica } from "@bar/shared";
import { create } from "zustand";
import type { PasoFlujo } from "../flujo/flujo";

/** Enlace del bot de WhatsApp: si es válido, el teléfono viene verificado y no se edita. */
export type InvitacionReserva =
  | { estado: "valida"; token: string; telefono: string }
  | { estado: "vencida" };

export interface DatosCliente {
  nombre: string;
  telefono: string;
}

interface EstadoReserva {
  pasos: PasoFlujo[];
  indice: number;
  /** 1 = avanzando, -1 = retrocediendo. Los temas lo usan para la dirección de la animación. */
  direccion: 1 | -1;
  barberoId: string | null;
  servicioId: string | null;
  fecha: string | null;
  horario: HorarioDisponible | null;
  cliente: DatosCliente;
  invitacion: InvitacionReserva | null;
  reserva: ReservaPublica | null;
}

interface AccionesReserva {
  iniciar(pasos: PasoFlujo[]): void;
  avanzar(): void;
  retroceder(): void;
  elegirBarbero(barberoId: string, servicioPorDefecto: string | null): void;
  elegirServicio(servicioId: string): void;
  elegirFecha(fecha: string): void;
  elegirHorario(horario: HorarioDisponible | null): void;
  actualizarCliente(datos: Partial<DatosCliente>): void;
  aplicarInvitacion(invitacion: InvitacionReserva, nombre: string | null): void;
  finalizar(reserva: ReservaPublica): void;
}

const inicial: EstadoReserva = {
  pasos: [],
  indice: 0,
  direccion: 1,
  barberoId: null,
  servicioId: null,
  fecha: null,
  horario: null,
  cliente: { nombre: "", telefono: "" },
  invitacion: null,
  reserva: null,
};

export const useAlmacenReserva = create<EstadoReserva & AccionesReserva>()((set) => ({
  ...inicial,

  iniciar: (pasos) => set({ ...inicial, pasos }),

  avanzar: () => set((s) => ({ indice: Math.min(s.indice + 1, s.pasos.length - 1), direccion: 1 })),

  retroceder: () => set((s) => ({ indice: Math.max(s.indice - 1, 0), direccion: -1 })),

  elegirBarbero: (barberoId, servicioPorDefecto) =>
    set((s) => ({
      barberoId,
      // Si el barbero cambia, se conserva el servicio solo si lo eligió el cliente y el nuevo barbero lo ofrece
      // (eso lo decide quien llama, pasando servicioPorDefecto).
      servicioId: servicioPorDefecto ?? (s.barberoId === barberoId ? s.servicioId : null),
      horario: null,
    })),

  elegirServicio: (servicioId) => set({ servicioId, horario: null }),

  elegirFecha: (fecha) => set({ fecha, horario: null }),

  elegirHorario: (horario) => set({ horario }),

  actualizarCliente: (datos) => set((s) => ({ cliente: { ...s.cliente, ...datos } })),

  aplicarInvitacion: (invitacion, nombre) =>
    set((s) => ({
      invitacion,
      cliente:
        invitacion.estado === "valida"
          ? { telefono: invitacion.telefono, nombre: s.cliente.nombre || nombre || "" }
          : s.cliente,
    })),

  finalizar: (reserva) =>
    set((s) => ({ reserva, indice: s.pasos.indexOf("confirmado"), direccion: 1 })),
}));
