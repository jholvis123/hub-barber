import { idBoton } from "../calculos/interpretar-mensaje.js";
import type { MensajeSaliente } from "../objetos-valor/mensaje-saliente.js";
import type { AvisoReserva } from "./aviso-reserva.js";

/**
 * Todos los textos del bot en un solo lugar: cambiar el tono o traducir no toca la lógica.
 * Negritas con *asteriscos* (formato de WhatsApp).
 */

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
    `🕐 ${a.horaTexto}`,
    `💵 ${a.precioTexto}`,
  ];
  if (a.direccion) lineas.push(`📍 ${a.direccion}`);
  return lineas.join("\n");
}

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function invitacionReserva(d: { nombreBarberia: string; nombreCliente: string | null; url: string }): MensajeSaliente {
  return {
    tipo: "enlace",
    cuerpo: `${saludo(d.nombreCliente)} 👋 Bienvenido a *${d.nombreBarberia}*.\n\nElige barbero, servicio y hora en nuestra agenda. Toma menos de un minuto.`,
    textoBoton: "Reservar cita",
    url: d.url,
    pie: "El enlace vale por 24 horas",
  };
}

export function confirmacionReserva(a: AvisoReserva, imagen?: Uint8Array): MensajeSaliente {
  return {
    tipo: "botones",
    imagen,
    cuerpo: `*¡Tu cita quedó agendada${a.nombreCliente ? `, ${primerNombre(a.nombreCliente)}` : ""}!*\n\n${detalle(a)}\n\n¿Nos confirmas que vienes?`,
    botones: [
      { id: idBoton("confirmar", a.reservaId), titulo: "Confirmar" },
      { id: idBoton("cancelar", a.reservaId), titulo: "Cancelar cita" },
    ],
    pie: a.nombreBarberia,
  };
}

export function recordatorio(a: AvisoReserva): MensajeSaliente {
  return {
    tipo: "botones",
    cuerpo: `⏰ *Recordatorio*\n\n${saludo(a.nombreCliente)} Hoy tienes cita en *${a.nombreBarberia}*.\n\n${detalle(a)}`,
    botones: [
      { id: idBoton("confirmar", a.reservaId), titulo: "Ahí estaré" },
      { id: idBoton("cancelar", a.reservaId), titulo: "Cancelar cita" },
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

/** Parámetros de las plantillas de Meta: {{1}} nombre, {{2}} servicio, {{3}} fecha, {{4}} hora. */
export function parametrosPlantilla(a: AvisoReserva): string[] {
  return [a.nombreCliente ? primerNombre(a.nombreCliente) : "cliente", `${a.servicio} con ${a.barbero}`, a.fechaTexto, a.horaTexto];
}
