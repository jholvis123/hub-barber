import type { AjustesWhatsapp } from "../puertos/conexiones-whatsapp.js";
import type { BarberiaMensajeria } from "../puertos/directorio-barberias.js";
import type { OpcionTocable, RespuestaConversacion } from "../puertos/conversaciones-whatsapp.js";
import { ajustarLimites, recortar, type BotonRespuesta, type FilaLista, type ImagenAlmacen, type MensajeSaliente } from "./mensaje-saliente.js";

/**
 * Botones del menú del bot. Cada id equivale a un comando escrito: al tocarlo, el bot responde con
 * sus reglas, igual que si el cliente lo hubiera escrito, sin pasar por la IA.
 */
const COMANDO_DE_BOTON: Record<string, string> = {
  "m:reservar": "reservar",
  "m:servicios": "servicios",
  "m:horarios": "horarios",
  "m:barberos": "barberos",
  "m:citas": "mis citas",
  "m:cancelar": "cancelar",
  "m:reprogramar": "reprogramar",
  "m:web": "web",
  "m:equipo": "equipo",
  "m:menu": "menu",
};

/** Abre la lista de "Más opciones"; no es un comando de la conversación. */
export const BOTON_MAS_OPCIONES = "m:opciones";

/** Comando escrito que equivale al botón del menú; null si el botón no es del menú. */
export function comandoDeBoton(botonId: string | null | undefined): string | null {
  return botonId ? COMANDO_DE_BOTON[botonId] ?? null : null;
}

export function presentacionInteractiva(ajustes: AjustesWhatsapp | undefined): boolean {
  return !!ajustes && (ajustes.presentacion?.interactivos ?? true);
}

/** Foto de la entrada del local, si la barbería la tiene y quiere fotos en el chat. */
export function fotoLocal(barberia: Pick<BarberiaMensajeria, "fotoEntrada" | "colorPrimario" | "ajustesWhatsapp">): ImagenAlmacen | undefined {
  if (!barberia.fotoEntrada || (barberia.ajustesWhatsapp?.presentacion?.imagenes ?? "todas") !== "todas") return undefined;
  return { clave: barberia.fotoEntrada, ...(barberia.colorPrimario ? { fondo: barberia.colorPrimario } : {}) };
}

function primerNombre(nombre: string | null): string | null {
  return nombre?.trim().split(/\s+/)[0] || null;
}

/**
 * Saludo «web primero», en dos mensajes porque WhatsApp no junta un botón de enlace con botones de
 * respuesta: arriba la foto del local con «Reservar en la web»; debajo, opciones para seguir conversando.
 */
export function bienvenidaWebPrimero(barberia: BarberiaMensajeria, nombreCliente: string | null, url: string,
  /** Saludo que redactó la IA con la personalidad de la barbería. */ saludoIa?: string): [MensajeSaliente, MensajeSaliente] {
  const ajustes = barberia.ajustesWhatsapp;
  const f = ajustes?.funciones;
  const nombre = primerNombre(nombreCliente);
  const saludo = saludoIa?.trim() || ajustes?.bienvenida?.trim() || `¡Hola${nombre ? `, ${nombre}` : ""}! 👋 Te damos la bienvenida a *${barberia.nombre}*.`;
  const imagen = fotoLocal(barberia);
  const enlace: MensajeSaliente = {
    tipo: "enlace", ...(imagen ? { imagen } : {}),
    cuerpo: `${saludo}\n\nMira nuestros servicios y elige barbero y hora en nuestra página: toma menos de un minuto.`,
    textoBoton: "Reservar en la web", url, ...(barberia.direccion ? { pie: barberia.direccion.slice(0, 60) } : {}),
  };
  const botones: BotonRespuesta[] = [
    ...(f?.servicios !== false ? [{ id: "m:servicios", titulo: "Servicios y precios" }] : []),
    ...(f?.horarios !== false ? [{ id: "m:horarios", titulo: "Horarios libres" }] : []),
    { id: BOTON_MAS_OPCIONES, titulo: "Más opciones" },
  ];
  return [enlace, { tipo: "botones", cuerpo: "¿O prefieres que te cuente algo antes? Escríbeme o toca una opción.", botones }];
}

/** Lista de "Más opciones": solo las funciones que la barbería tiene activas por chat. */
export function listaMasOpciones(barberia: BarberiaMensajeria): MensajeSaliente {
  const f = barberia.ajustesWhatsapp?.funciones;
  const activa = (clave: keyof NonNullable<typeof f>) => f?.[clave] !== false;
  const citas: FilaLista[] = [
    ...(activa("horarios") ? [{ id: "m:horarios", titulo: "Ver horarios libres", descripcion: "Los próximos turnos disponibles" }] : []),
    { id: "m:citas", titulo: "Mis citas", descripcion: "Las citas que tienes agendadas" },
    ...(activa("cancelaciones") ? [{ id: "m:cancelar", titulo: "Cancelar una cita", descripcion: "Libera tu turno si no puedes venir" }] : []),
  ];
  const local: FilaLista[] = [
    ...(activa("barberos") ? [{ id: "m:barberos", titulo: "Nuestro equipo", descripcion: "Quién atiende y qué hace cada uno" }] : []),
    { id: "m:web", titulo: "Reservar en la web", descripcion: "Elige todo desde la agenda en línea" },
    { id: "m:equipo", titulo: "Hablar con el local", descripcion: barberia.direccion ?? "Cómo contactar al equipo" },
  ];
  return {
    tipo: "lista",
    encabezado: barberia.nombre,
    cuerpo: "Elige lo que necesitas y te respondo al momento.",
    textoBoton: "Ver opciones",
    secciones: [{ titulo: "Tus citas", filas: citas }, { titulo: "El local", filas: local }],
    pie: "O escribe tu consulta",
  };
}

/** Datos de la ficha para describir las filas de «Más opciones». */
export interface ResumenFicha {
  horarioHoy: string | null;
  pagos: string | null;
  barberos: number;
  promociones: boolean;
  sellos: boolean;
}

/** «Más opciones» del guion general: 7 filas; las que la barbería no puede responder no aparecen. */
export function listaMasOpcionesGuion(barberia: BarberiaMensajeria, r: ResumenFicha): MensajeSaliente {
  const f = barberia.ajustesWhatsapp?.funciones;
  const activa = (clave: keyof NonNullable<typeof f>) => f?.[clave] !== false;
  const local: FilaLista[] = [
    { id: "g:horario_local", titulo: "Horario y ubicación", descripcion: r.horarioHoy ?? barberia.direccion ?? "Cuándo abrimos y cómo llegar" },
    { id: "g:pagos", titulo: "Formas de pago", descripcion: r.pagos ?? "Cómo puedes pagar" },
    ...(activa("barberos") ? [{ id: "m:barberos", titulo: "Nuestros barberos", descripcion: r.barberos === 1 ? "1 barbero" : `${r.barberos} barberos` }] : []),
  ];
  const tuyo: FilaLista[] = [
    { id: "m:citas", titulo: "Mis citas", descripcion: activa("cancelaciones") ? "Ver, cambiar o cancelar" : "Ver tus citas" },
    ...(r.promociones ? [{ id: "g:promociones", titulo: "Promociones", descripcion: "Lo vigente ahora" }] : []),
    ...(r.sellos ? [{ id: "g:sellos", titulo: "Tarjeta de sellos", descripcion: "Cuántos te faltan" }] : []),
    { id: "g:persona", titulo: "Hablar con alguien", descripcion: "Te atiende el equipo" },
  ];
  return {
    tipo: "lista", encabezado: barberia.nombre, cuerpo: "Elige lo que necesitas:", textoBoton: "Ver opciones",
    secciones: [{ titulo: "El local", filas: local }, { titulo: "Para ti", filas: tuyo }], pie: "O escribe tu consulta",
  };
}

/**
 * Respuesta de la conversación con sus opciones para tocar: hasta 3 como botones, más como lista.
 * El texto se conserva igual (sirve también a quien prefiere escribir).
 */
export function respuestaConOpciones(texto: string, opciones: OpcionTocable[], imagen?: ImagenAlmacen): MensajeSaliente {
  if (opciones.length <= 3 && new Set(opciones.map((opcion) => recortar(opcion.titulo, 20))).size === opciones.length) {
    return { tipo: "botones", cuerpo: texto, botones: opciones.map((o) => ({ id: o.id, titulo: o.titulo })), ...(imagen && { imagen }) };
  }
  return {
    tipo: "lista", cuerpo: texto, textoBoton: "Elegir",
    secciones: [{ filas: opciones.slice(0, 10).map((o) => ({ id: o.id, titulo: o.titulo, ...(o.descripcion ? { descripcion: o.descripcion } : {}) })) }],
  };
}

/** Previsualización sin credenciales ni IDs accionables. Aplica los mismos límites que el canal real. */
export function vistaPreviaConversacion(respuesta: RespuestaConversacion, ajustes: AjustesWhatsapp) {
  const ficha = respuesta.fichaServicio;
  const imagen = ficha?.imagenUrl && (ajustes.presentacion?.imagenes ?? "todas") === "todas"
    ? { url: ficha.imagenUrl, alt: ficha.nombre } : undefined;
  if (!presentacionInteractiva(ajustes) || !respuesta.tocables?.length) return imagen ? { imagen, opciones: [] } : undefined;
  const mensaje = ajustarLimites(respuestaConOpciones(respuesta.texto, respuesta.tocables));
  if (mensaje.tipo === "botones") return { imagen, tipoOpciones: "botones" as const, opciones: mensaje.botones.map(({ titulo }) => ({ titulo })) };
  if (mensaje.tipo === "lista") return { tipoOpciones: "lista" as const,
    opciones: mensaje.secciones.flatMap(({ filas }) => filas.map(({ titulo, descripcion }) => ({ titulo, descripcion }))) };
}
