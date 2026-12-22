import { z } from "zod";

export const esquemaHistorialRechazado = z.object({
  messaging_product: z.literal("whatsapp"),
  metadata: z.object({ phone_number_id: z.string().regex(/^\d{5,32}$/) }),
  history: z.array(z.object({ errors: z.array(z.object({ code: z.literal(2593109) })).min(1) })).min(1),
});

/** Lo que Meta envía al webhook (solo los campos que usamos; el resto se ignora). */
const esquemaMensaje = z.object({
  id: z.string(),
  from: z.string().optional(),
  from_user_id: z.string().optional(),
  timestamp: z.string(),
  type: z.string(),
  text: z.object({ body: z.string() }).optional(),
  audio: z.object({ id: z.string().regex(/^\d{5,32}$/) }).optional().catch(undefined),
  interactive: z
    .object({
      type: z.string(),
      button_reply: z.object({ id: z.string(), title: z.string() }).optional(),
      list_reply: z.object({ id: z.string(), title: z.string() }).optional(),
    })
    .optional(),
  /** Respuesta rápida de una plantilla. */
  button: z.object({ payload: z.string(), text: z.string() }).optional(),
  /** Foto que manda el cliente (referencia de corte). */
  image: z.object({ id: z.string().max(256), mime_type: z.string().max(100).optional() }).optional(),
  /** Mensaje citado (responder a un mensaje): el dueño contesta así una consulta. */
  context: z.object({ id: z.string().max(256).optional() }).optional(),
});

export const esquemaWebhook = z.object({
  object: z.string(),
  entry: z.array(
    z.object({
      id: z.string().optional(),
      time: z.number().int().positive().optional(),
      changes: z.array(
        z.object({
          field: z.string(),
          value: z.object({
            metadata: z.object({ phone_number_id: z.string(), display_phone_number: z.string().optional() }).optional(),
            event: z.string().optional(),
            waba_info: z.object({ waba_id: z.string(), partner_app_id: z.string().optional() }).optional(),
            contacts: z.array(z.object({ wa_id: z.string().optional(), profile: z.object({ name: z.string() }).optional() })).optional(),
            messages: z.array(esquemaMensaje).optional(),
            message_echoes: z.array(z.object({
              id: z.string().min(1).max(256), from: z.string().optional(), to: z.string().optional(), to_user_id: z.string().optional(),
              timestamp: z.string(), type: z.string(), text: z.object({ body: z.string().max(4096) }).optional(),
            })).optional(),
            statuses: z.array(z.object({
              id: z.string().min(1).max(256), status: z.string(), errors: z.array(z.object({ code: z.number().int() })).optional(),
            })).optional(),
            history: z.array(z.unknown()).optional(),
            state_sync: z.array(z.unknown()).optional(),
          }),
        }),
      ),
    }),
  ),
});

export type CuerpoWebhook = z.infer<typeof esquemaWebhook>;
export type MensajeWebhook = z.infer<typeof esquemaMensaje>;

export const esquemaVerificacion = z.object({
  "hub.mode": z.string(),
  "hub.verify_token": z.string(),
  "hub.challenge": z.string(),
});
