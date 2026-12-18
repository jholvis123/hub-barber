/** Texto legible para cada acción que registra la auditoría del backend. */
const ACCIONES: Record<string, string> = {
  "sesion.iniciar": "Entró al panel",
  "sesion.fallida": "Intento de entrada fallido",
  "administrador.crear": "Creó un administrador",
  "administrador.contrasena": "Cambió su contraseña",
  "barberia.crear": "Creó la barbería",
  "barberia.actualizar": "Editó la barbería",
  "barberia.foto-entrada": "Cambió la foto de la entrada",
  "servicio.crear": "Creó un servicio",
  "servicio.actualizar": "Editó un servicio",
  "servicio.ordenar": "Reordenó los servicios",
  "servicio.media": "Subió la foto o el video de un servicio",
  "servicio.media-quitar": "Quitó la foto o el video de un servicio",
  "barbero.crear": "Agregó un barbero",
  "barbero.actualizar": "Editó un barbero",
  "barbero.ordenar": "Reordenó los barberos",
  "barbero.servicios": "Cambió los servicios de un barbero",
  "barbero.foto": "Subió una foto",
  "barbero.foto-eliminar": "Quitó una foto",
  "barbero.horario": "Cambió un horario",
  "barbero.bloqueo-crear": "Bloqueó un horario",
  "barbero.bloqueo-eliminar": "Quitó un bloqueo",
  "reserva.confirmar": "Confirmó una cita",
  "reserva.cancelar": "Canceló una cita",
  "reserva.completar": "Marcó que el cliente vino",
  "reserva.no-asistio": "Marcó que el cliente no vino",
};

export function describirAccion(accion: string): string {
  return ACCIONES[accion] ?? accion;
}

/** Resumen corto de los detalles guardados (nombre, campos cambiados…). */
export function resumirDetalles(detalles: unknown): string {
  if (!detalles || typeof detalles !== "object") return "";
  const d = detalles as Record<string, unknown>;
  const partes: string[] = [];
  for (const clave of ["nombre", "slug", "correo", "motivo"]) {
    if (typeof d[clave] === "string") partes.push(d[clave] as string);
  }
  if (d.tipo === "retrato" || d.tipo === "cuerpo") partes.push(d.tipo === "retrato" ? "retrato" : "cuerpo entero");
  if (d.cambios && typeof d.cambios === "object") {
    const cambios = d.cambios as Record<string, unknown>;
    if (typeof cambios.activa === "boolean") partes.push(cambios.activa ? "la activó" : "la desactivó");
    if (typeof cambios.activo === "boolean") partes.push(cambios.activo ? "lo activó" : "lo desactivó");
    const campos = [...new Set(Object.keys(cambios).filter((c) => c !== "activa" && c !== "activo").map((c) => NOMBRES_CAMPOS[c] ?? c))];
    if (campos.length) partes.push(`cambió ${campos.join(", ")}`);
  }
  if (typeof d.reservasAfectadas === "number" && d.reservasAfectadas > 0) partes.push(`${d.reservasAfectadas} cita(s) afectada(s)`);
  return partes.join(" · ");
}

const NOMBRES_CAMPOS: Record<string, string> = {
  nombre: "nombre",
  slug: "enlace",
  direccion: "dirección",
  latitud: "ubicación en el mapa",
  longitud: "ubicación en el mapa",
  zonaHoraria: "zona horaria",
  temaId: "tema",
  marca: "colores",
  pedirServicio: "elección de servicio",
  estiloServicios: "vista de servicios",
  estiloBarberos: "fondo de barberos",
  whatsappNumero: "WhatsApp",
  whatsappPhoneNumberId: "ID de WhatsApp",
  whatsappDueno: "WhatsApp del dueño",
  whatsapp: "WhatsApp",
  especialidad: "especialidad",
  descripcion: "descripción",
  precioCentavos: "precio",
  duracionMin: "duración",
};
