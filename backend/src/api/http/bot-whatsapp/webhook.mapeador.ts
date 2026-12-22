import type { MensajeEntrante } from "../../../application/bot-whatsapp/mensajes/mensaje-entrante.js";
import type { CuerpoWebhook, MensajeWebhook } from "./webhook.esquemas.js";
import type { EventoEntrega, EventoHumano } from "../../../application/bot-whatsapp/puertos/atencion-whatsapp.js";
import type { EventoCoex, HistorialCoex } from "../../../application/bot-whatsapp/puertos/sincronizacion-coex.js";
import { z } from "zod";

function destinatario(telefono?: string, bsuid?: string) {
  if (telefono && /^\+?[1-9]\d{5,14}$/.test(telefono)) return `+${telefono.replace(/^\+/, "")}`;
  return limpiarBsuid(bsuid) ?? null;
}

const tramoHistorial = z.object({
  metadata: z.object({ progress: z.number() }).optional(),
  errors: z.array(z.object({ code: z.number() })).optional(),
  threads: z.array(z.object({
    id: z.string().optional(), context: z.object({ wa_id: z.string().optional(), user_id: z.string().optional() }).optional(),
    messages: z.array(z.object({ id: z.string().min(1).max(256), from: z.string().optional(), from_user_id: z.string().optional(),
      timestamp: z.string(), type: z.string(), text: z.object({ body: z.string().max(4096) }).optional() })),
  })).optional(),
});
const cambioContacto = z.object({
  type: z.literal("contact"), action: z.enum(["add", "remove"]), metadata: z.object({ timestamp: z.string() }),
  contact: z.object({ phone_number: z.string().optional(), user_id: z.string().optional(), full_name: z.string().optional() }),
});

export function sincronizacionDesdeWebhook(cuerpo: CuerpoWebhook): EventoCoex[] {
  if (cuerpo.object !== "whatsapp_business_account") return [];
  const eventos: EventoCoex[] = [];
  for (const { id: wabaId, changes } of cuerpo.entry) {
    if (!wabaId) continue;
    for (const { field, value } of changes) {
      const phoneNumberId = value.metadata?.phone_number_id;
      if (!phoneNumberId) continue;
      if (field === "history" && value.history?.length) {
        const mensajes: HistorialCoex[] = [];
        const numero = destinatario(value.metadata?.display_phone_number?.replace(/\D/g, ""));
        let estado: NonNullable<EventoCoex["historial"]>["estado"] = "recibiendo";
        for (const bruto of value.history) {
          const tramo = tramoHistorial.safeParse(bruto).data;
          if (!tramo) continue;
          if (tramo.errors?.length) { estado = "rechazada"; break; }
          if (tramo.metadata?.progress === 100) estado = "completada";
          if (!numero) continue;
          for (const hilo of tramo.threads ?? []) {
            const cliente = destinatario(hilo.context?.wa_id ?? hilo.id, hilo.context?.user_id);
            if (!cliente || cliente === numero) continue;
            for (const m of hilo.messages) {
              const remitente = destinatario(m.from, m.from_user_id);
              const fecha = fechaEvento(m.timestamp);
              const esCliente = remitente === cliente || !!hilo.context?.user_id && remitente === hilo.context.user_id;
              if (fecha && m.type === "text" && m.text && (esCliente || remitente === numero)) {
                mensajes.push({ id: m.id, cliente, entrante: esCliente, fecha, texto: m.text.body });
              }
            }
          }
        }
        eventos.push({ wabaId, phoneNumberId, historial: { estado, mensajes: estado === "rechazada" ? [] : mensajes } });
      }
      if (field === "smb_app_state_sync" && value.state_sync?.length) {
        const contactos = value.state_sync.flatMap((bruto) => {
          const c = cambioContacto.safeParse(bruto).data;
          if (!c) return [];
          const identidad = destinatario(c.contact.phone_number, c.contact.user_id);
          const fecha = fechaEvento(c.metadata.timestamp);
          if (!fecha || !identidad) return [];
          return [{ identidad, fecha, eliminado: c.action === "remove", nombre: c.action === "remove" ? null : c.contact.full_name?.slice(0, 120) ?? null }];
        });
        if (contactos.length) eventos.push({ wabaId, phoneNumberId, contactos });
      }
    }
  }
  return eventos;
}

function limpiarBsuid(bsuid?: string) {
  return bsuid && /^[A-Z]{2}\.[A-Za-z0-9]{1,126}$/.test(bsuid) ? bsuid : undefined;
}

function fechaEvento(timestamp: string) {
  const ms = Number(timestamp) * 1000;
  return Number.isFinite(ms) && ms > 0 && ms <= Date.now() + 60_000 ? new Date(Math.min(Date.now(), ms)) : null;
}

/** Convierte el formato de Meta en mensajes del dominio. */
export function mensajesDesdeWebhook(cuerpo: CuerpoWebhook): MensajeEntrante[] {
  const mensajes: MensajeEntrante[] = [];
  if (cuerpo.object !== "whatsapp_business_account") return mensajes;
  for (const entrada of cuerpo.entry) {
    for (const cambio of entrada.changes) {
      const { metadata, contacts = [], messages = [] } = cambio.value;
      if (cambio.field !== "messages" || !metadata) continue; // ej. avisos de "entregado" / "leído"
      for (const m of messages) {
        const cliente = destinatario(m.from, m.from_user_id);
        const fecha = fechaEvento(m.timestamp);
        if (!cliente || !fecha || cliente === destinatario(metadata.display_phone_number?.replace(/\D/g, ""))) continue;
        const contacto = m.from ? contacts.find((c) => c.wa_id === m.from) : undefined;
        mensajes.push({
          waMessageId: m.id,
          phoneNumberId: metadata.phone_number_id,
          ...(entrada.id && { messagingAccountId: entrada.id }),
          ...(limpiarBsuid(m.from_user_id) && { bsuid: m.from_user_id }),
          telefono: cliente,
          nombrePerfil: contacto?.profile?.name?.trim() || null,
          ...contenido(m),
          ...(m.context?.id && { citaId: m.context.id }),
          recibidoEn: fecha,
        });
      }
    }
  }
  return mensajes;
}

export function actividadDesdeWebhook(cuerpo: CuerpoWebhook) {
  const ecos: EventoHumano[] = [];
  const entregas: EventoEntrega[] = [];
  if (cuerpo.object !== "whatsapp_business_account") return { ecos, entregas };
  for (const { id: cuenta, changes } of cuerpo.entry) {
    if (!cuenta) continue;
    for (const { field, value } of changes) {
      const phoneNumberId = value.metadata?.phone_number_id;
      if (!phoneNumberId) continue;
      if (field === "smb_message_echoes") for (const eco of value.message_echoes ?? []) {
        const cliente = destinatario(eco.to, eco.to_user_id);
        const fecha = fechaEvento(eco.timestamp);
        if (!cliente || !fecha || (eco.to && eco.to === eco.from)) continue;
        const numero = value.metadata?.display_phone_number?.replace(/\D/g, "");
        if (numero && eco.from?.replace(/^\+/, "") !== numero) continue;
        ecos.push({ cuenta, phoneNumberId, cliente, fecha, id: eco.id, texto: eco.text?.body ?? null, tipo: eco.type,
          bsuid: limpiarBsuid(eco.to_user_id) });
      }
      if (field === "messages") for (const e of value.statuses ?? []) {
        if (e.status === "sent" || e.status === "delivered" || e.status === "read" || e.status === "failed") {
          entregas.push({ cuenta, phoneNumberId, id: e.id, estado: e.status, codigo: e.errors?.[0]?.code ?? null });
        }
      }
    }
  }
  return { ecos, entregas };
}

export function revocacionesDesdeWebhook(cuerpo: CuerpoWebhook, appId: string) {
  const revocaciones: { cuenta: string; fecha: Date; accion: "revocar" | "suspender" | "reconectar" }[] = [];
  if (cuerpo.object !== "whatsapp_business_account") return revocaciones;
  for (const entrada of cuerpo.entry) {
    if (!entrada.time || entrada.time * 1000 > Date.now() + 60_000) continue;
    for (const { field, value } of entrada.changes) {
      if (field !== "account_update") continue;
      if (value.event === "PARTNER_APP_UNINSTALLED" && value.waba_info?.partner_app_id !== appId) continue;
      if (!["PARTNER_REMOVED", "PARTNER_APP_UNINSTALLED", "ACCOUNT_DELETED", "ACCOUNT_OFFBOARDED", "ACCOUNT_RECONNECTED"].includes(value.event ?? "")) continue;
      const cuenta = value.waba_info?.waba_id ?? entrada.id;
      const accion = value.event === "ACCOUNT_OFFBOARDED" ? "suspender" : value.event === "ACCOUNT_RECONNECTED" ? "reconectar" : "revocar";
      if (cuenta && /^\d{5,32}$/.test(cuenta)) revocaciones.push({ cuenta, fecha: new Date(entrada.time * 1000 + 999), accion });
    }
  }
  return revocaciones;
}

function contenido(m: MensajeWebhook): Pick<MensajeEntrante, "tipo" | "texto" | "botonId" | "audioId" | "noTexto" | "mediaId"> {
  if (m.type === "text" && m.text) return { tipo: "texto", texto: m.text.body, botonId: null };
  if (m.type === "audio") return { tipo: "audio", texto: null, botonId: null,
    ...(m.audio && /^\d{5,32}$/.test(m.audio.id) && { audioId: m.audio.id }) };
  const respuesta = m.interactive?.button_reply ?? m.interactive?.list_reply;
  if (m.type === "interactive" && respuesta) return { tipo: "boton", texto: respuesta.title, botonId: respuesta.id };
  if (m.type === "button" && m.button) return { tipo: "boton", texto: m.button.text, botonId: m.button.payload };
  if (m.type === "image" && m.image) return { tipo: "otro", texto: null, botonId: null, noTexto: "imagen", mediaId: m.image.id };
  return { tipo: "otro", texto: null, botonId: null, noTexto: m.type === "voice" ? "audio" : "otro" };
}
