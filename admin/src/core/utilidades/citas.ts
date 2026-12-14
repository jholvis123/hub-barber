import type { AccionCita, CitaAgenda, EstadoCita } from "@bar/shared";

export const ESTADOS_CITA: Record<EstadoCita, { texto: string; tono: "exito" | "alerta" | "peligro" | "neutro" | "acento" }> = {
  PENDIENTE: { texto: "Sin confirmar", tono: "alerta" },
  CONFIRMADA: { texto: "Confirmada", tono: "acento" },
  COMPLETADA: { texto: "Atendida", tono: "exito" },
  NO_ASISTIO: { texto: "No vino", tono: "peligro" },
  CANCELADA: { texto: "Cancelada", tono: "neutro" },
};

/** Qué acciones tienen sentido para una cita ahora (mismas reglas que el backend). */
export function accionesPosibles(cita: Pick<CitaAgenda, "estado" | "inicio">, ahora: Date): AccionCita[] {
  if (cita.estado !== "PENDIENTE" && cita.estado !== "CONFIRMADA") return [];
  const empezo = new Date(cita.inicio) <= ahora;
  if (empezo) return ["completar", "no-asistio"];
  return cita.estado === "PENDIENTE" ? ["confirmar", "cancelar"] : ["cancelar"];
}

export const TEXTO_ACCION: Record<AccionCita, string> = {
  confirmar: "Confirmar",
  cancelar: "Cancelar",
  completar: "Vino",
  "no-asistio": "No vino",
};

/** "2026-12-14" + 1 -> "2026-12-15" (fechas de calendario, sin zona horaria). */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** Enlace para escribirle al cliente por WhatsApp desde el panel. */
export function enlaceWhatsapp(telefono: string): string {
  return `https://wa.me/${telefono.replace(/\D/g, "")}`;
}
