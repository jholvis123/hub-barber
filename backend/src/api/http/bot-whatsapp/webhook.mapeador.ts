import type { MensajeEntrante } from "../../../application/bot-whatsapp/mensajes/mensaje-entrante.js";
import type { CuerpoWebhook, MensajeWebhook } from "./webhook.esquemas.js";

/** Convierte el formato de Meta en mensajes del dominio. */
export function mensajesDesdeWebhook(cuerpo: CuerpoWebhook): MensajeEntrante[] {
  const mensajes: MensajeEntrante[] = [];
  for (const entrada of cuerpo.entry) {
    for (const cambio of entrada.changes) {
      const { metadata, contacts = [], messages = [] } = cambio.value;
      if (cambio.field !== "messages" || !metadata) continue; // ej. avisos de "entregado" / "leído"
      for (const m of messages) {
        // Meta puede omitir el teléfono. El flujo actual requiere un número para identificar a la reserva.
        const telefono = m.from;
        if (!telefono || !/^[1-9]\d{5,14}$/.test(telefono)) continue;
        const contacto = contacts.find((c) => c.wa_id === telefono);
        mensajes.push({
          waMessageId: m.id,
          phoneNumberId: metadata.phone_number_id,
          telefono: `+${telefono}`,
          nombrePerfil: contacto?.profile?.name?.trim() || null,
          ...contenido(m),
          recibidoEn: new Date(Number(m.timestamp) * 1000),
        });
      }
    }
  }
  return mensajes;
}

function contenido(m: MensajeWebhook): Pick<MensajeEntrante, "tipo" | "texto" | "botonId"> {
  if (m.type === "text" && m.text) return { tipo: "texto", texto: m.text.body, botonId: null };
  const respuesta = m.interactive?.button_reply ?? m.interactive?.list_reply;
  if (m.type === "interactive" && respuesta) return { tipo: "boton", texto: respuesta.title, botonId: respuesta.id };
  if (m.type === "button" && m.button) return { tipo: "boton", texto: m.button.text, botonId: m.button.payload };
  return { tipo: "otro", texto: null, botonId: null };
}
