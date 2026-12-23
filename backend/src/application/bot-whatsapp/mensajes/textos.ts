import { idBoton, idBotonEquipo } from "./interpretar-mensaje.js";
import type { ImagenAlmacen, MensajeSaliente } from "./mensaje-saliente.js";
import type { AvisoReserva } from "./aviso-reserva.js";

/** Todos los textos del bot en un solo lugar: cambiar el tono o traducir no toca la lógica. */

function saludo(nombre: string | null): string {
  return nombre ? `¡Hola ${primerNombre(nombre)}!` : "¡Hola!";
}

function primerNombre(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? nombre;
}

function detalle(a: AvisoReserva): string {
  const lineas = [
    `✂️ ${a.servicio} con ${a.barbero}`,
    `📅 ${capitalizar(a.fechaTexto)}`,
    `🕐 ${a.horaTexto}${a.duracionMin ? ` · ${a.duracionMin} min` : ""}`,
    `💵 ${a.precioTexto}`,
  ];
  if (a.direccion) lineas.push(`📍 ${a.direccion}`);
  return lineas.join("\n");
}

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function invitacionReserva(d: { nombreBarberia: string; nombreCliente: string | null; url: string; imagen?: ImagenAlmacen;
  cuerpo?: string; textoBoton?: string }): MensajeSaliente {
  return {
    tipo: "enlace",
    ...(d.imagen ? { imagen: d.imagen } : {}),
    cuerpo: d.cuerpo ?? `${saludo(d.nombreCliente)} 👋 Bienvenido a *${d.nombreBarberia}*.\n\nElige barbero, servicio y hora en nuestra agenda. Toma menos de un minuto.`,
    textoBoton: d.textoBoton ?? "Reservar cita",
    url: d.url,
    pie: "El enlace vale por 24 horas",
  };
}

export function confirmacionReserva(a: AvisoReserva, imagen?: Uint8Array, interactivos = true): MensajeSaliente {
  const cuerpo = `*¡Tu cita quedó agendada${a.nombreCliente ? `, ${primerNombre(a.nombreCliente)}` : ""}!*\n\n${detalle(a)}`;
  if (!interactivos) return { tipo: "texto", texto: `${cuerpo}\n\nEscribe «mis citas» para consultar tu reserva.` };
  return {
    tipo: "botones",
    imagen,
    cuerpo: `${cuerpo}\n\n¿Nos confirmas que vienes?`,
    botones: [
      { id: idBoton("confirmar", a.reservaId), titulo: "Confirmar" },
      { id: idBoton("cancelar", a.reservaId), titulo: "Cancelar cita" },
    ],
    pie: a.nombreBarberia,
  };
}

/** Tarjeta de una cita que el cliente ya confirmó en el chat: informa y deja cancelar, sin volver a preguntar. */
export function citaConfirmada(a: AvisoReserva, imagen?: Uint8Array): MensajeSaliente {
  return {
    tipo: "botones",
    imagen,
    cuerpo: `*¡Tu cita está confirmada${a.nombreCliente ? `, ${primerNombre(a.nombreCliente)}` : ""}!*\n\n${detalle(a)}\n\nTe esperamos. Si no puedes venir, avísanos con tiempo.`,
    botones: [{ id: idBoton("cancelar", a.reservaId), titulo: "Cancelar cita" }],
    pie: a.nombreBarberia,
  };
}

export function recordatorio(a: AvisoReserva, opciones = { interactivos: true, cancelar: true, reprogramar: false }): MensajeSaliente {
  const cuerpo = `⏰ *Recordatorio*\n\n${saludo(a.nombreCliente)} Tienes cita en *${a.nombreBarberia}*.\n\n${detalle(a)}`;
  if (!opciones.interactivos) return { tipo: "texto", texto: cuerpo };
  return {
    tipo: "botones",
    cuerpo,
    botones: [
      { id: idBoton("confirmar", a.reservaId), titulo: "Ahí estaré" },
      ...(opciones.reprogramar ? [{ id: `r:${a.reservaId}`, titulo: "Cambiar horario" }] : []),
      ...(opciones.cancelar ? [{ id: idBoton("cancelar", a.reservaId), titulo: "Cancelar cita" }] : []),
    ],
  };
}

export function reservaConfirmada(a: AvisoReserva): MensajeSaliente {
  return {
    tipo: "texto",
    texto: `✅ ¡Listo${a.nombreCliente ? `, ${primerNombre(a.nombreCliente)}` : ""}! Te esperamos el ${a.fechaTexto} a las ${a.horaTexto}.`,
  };
}

export function reservaCancelada(d: { url: string }): MensajeSaliente {
  return {
    tipo: "enlace",
    cuerpo: "Tu cita fue cancelada. Cuando quieras, agenda otra hora:",
    textoBoton: "Agendar otra",
    url: d.url,
  };
}

export function canceladaPorBarberia(a: AvisoReserva, url: string): MensajeSaliente {
  return {
    tipo: "enlace",
    cuerpo: `${saludo(a.nombreCliente)} Lamentamos avisarte que *${a.nombreBarberia}* tuvo que cancelar tu cita:\n\n${detalle(a)}\n\nDisculpa las molestias. Elige otra hora cuando quieras:`,
    textoBoton: "Elegir otra hora",
    url,
    pie: "El enlace vale por 24 horas",
  };
}

export function reservaNoEncontrada(): MensajeSaliente {
  return { tipo: "texto", texto: "No encontramos esa reserva. Escríbenos \"hola\" para agendar una nueva." };
}

export function reservaNoModificable(): MensajeSaliente {
  return { tipo: "texto", texto: "Esa reserva ya no se puede cambiar. Si necesitas ayuda, escríbenos por aquí." };
}

// ─── Avisos al equipo (barbero y dueño) ───

const TITULOS_EQUIPO = {
  creada: { icono: "🆕", titulo: "Nueva cita" },
  confirmada: { icono: "✅", titulo: "Cita confirmada por el cliente" },
  cancelada: { icono: "❌", titulo: "Cita cancelada por el cliente" },
  pagada: { icono: "💳", titulo: "Nueva cita con adelanto pagado" },
} as const;

export type EventoAvisoEquipo = keyof typeof TITULOS_EQUIPO;

function clienteEquipo(a: AvisoReserva, telefono: string): string {
  return a.nombreCliente ? `${a.nombreCliente} · ${telefono}` : telefono;
}

/** Lo que recibe el barbero o el dueño cuando una cita se crea, se confirma o se cancela. */
export function avisoEquipo(evento: EventoAvisoEquipo, a: AvisoReserva, telefonoCliente: string,
  estado?: "PENDIENTE" | "CONFIRMADA" | string): MensajeSaliente {
  const { icono, titulo } = TITULOS_EQUIPO[evento];
  const lineas = [
    `${icono} *${titulo}*`,
    "",
    `👤 ${clienteEquipo(a, telefonoCliente)}`,
    `✂️ ${a.servicio} con ${a.barbero}`,
    `📅 ${capitalizar(a.fechaTexto)}`,
    `🕐 ${a.horaTexto}${a.duracionMin ? ` · ${a.duracionMin} min` : ""}`,
  ];
  if (evento === "cancelada") lineas.push("", "El horario quedó libre en la agenda.");
  if (evento === "pagada") lineas.push("", "✅ Confirmada: el admin verificó el adelanto por QR.");
  // En una cita nueva, el equipo puede confirmarla o cancelarla sin abrir el panel.
  if (evento === "creada" && (estado === "PENDIENTE" || estado === "CONFIRMADA")) {
    if (estado === "CONFIRMADA") lineas.push("", "✅ El cliente ya la confirmó.");
    return {
      tipo: "botones",
      cuerpo: lineas.join("\n"),
      botones: [
        ...(estado === "PENDIENTE" ? [{ id: idBotonEquipo("confirmar", a.reservaId), titulo: "Confirmar cita" }] : []),
        { id: idBotonEquipo("cancelar", a.reservaId), titulo: "Cancelar cita" },
      ],
      pie: a.nombreBarberia,
    };
  }
  return { tipo: "texto", texto: lineas.join("\n") };
}

/** Parámetros de la plantilla del equipo. */
export function parametrosPlantillaEquipo(evento: EventoAvisoEquipo, a: AvisoReserva, telefonoCliente: string): string[] {
  return [TITULOS_EQUIPO[evento].titulo, clienteEquipo(a, telefonoCliente), `${a.servicio} con ${a.barbero}`,
    `${a.fechaTexto}, ${a.horaTexto}${a.duracionMin ? ` · ${a.duracionMin} min` : ""}`];
}

/** Respuesta al barbero o al dueño después de tocar un botón del aviso. */
export function respuestaAccionEquipo(accion: "confirmar" | "cancelar", a: AvisoReserva, resultado: "hecho" | "no-modificable" | "sin-permiso" | "no-encontrada"): MensajeSaliente {
  const cita = `${a.nombreCliente ?? "el cliente"} · ${a.servicio}, ${a.fechaTexto} ${a.horaTexto}`;
  const textosResultado = {
    hecho: accion === "confirmar" ? `✅ Confirmaste la cita de ${cita}.` : `❌ Cancelaste la cita de ${cita}. Le avisamos al cliente y el horario quedó libre.`,
    "no-modificable": `Esa cita ya no se puede ${accion === "confirmar" ? "confirmar" : "cancelar"} (${cita}). Revísala en el panel.`,
    "sin-permiso": "Este número no puede cambiar esa cita.",
    "no-encontrada": "No encontré esa cita.",
  };
  return { tipo: "texto", texto: textosResultado[resultado] };
}

/** Al cliente, cuando la barbería confirma su cita. */
export function citaConfirmadaPorBarberia(a: AvisoReserva): MensajeSaliente {
  return { tipo: "texto", texto: `✅ *${a.nombreBarberia}* confirmó tu cita.\n\n${detalle(a)}\n\n¡Te esperamos!` };
}

/** Respuesta al equipo: confirma que recibe avisos. */
export function bienvenidaEquipo(nombreBarberia: string): MensajeSaliente {
  return {
    tipo: "texto",
    texto: `👋 Este número está registrado en el equipo de *${nombreBarberia}*.\n\nPor aquí te llegarán los avisos de citas nuevas, confirmadas y canceladas. En cada cita nueva puedes tocar «Confirmar cita» o «Cancelar cita».`,
  };
}

/** Parámetros de las plantillas de Meta: {{1}} nombre, {{2}} servicio, {{3}} fecha, {{4}} hora. */
export function parametrosPlantilla(a: AvisoReserva): string[] {
  return [a.nombreCliente ? primerNombre(a.nombreCliente) : "cliente", `${a.servicio} con ${a.barbero}`, a.fechaTexto, a.horaTexto];
}
