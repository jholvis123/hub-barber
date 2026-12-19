import { z } from "zod";

/** Lo que Meta envía al webhook (solo los campos que usamos; el resto se ignora). */
const esquemaMensaje = z.object({
  id: z.string(),
  from: z.string().optional(),
  timestamp: z.string(),
  type: z.string(),
  text: z.object({ body: z.string() }).optional(),
  interactive: z
    .object({
      type: z.string(),
      button_reply: z.object({ id: z.string(), title: z.string() }).optional(),
      list_reply: z.object({ id: z.string(), title: z.string() }).optional(),
    })
    .optional(),
  /** Respuesta rápida de una plantilla. */
  button: z.object({ payload: z.string(), text: z.string() }).optional(),
});

export const esquemaWebhook = z.object({
  object: z.string(),
  entry: z.array(
    z.object({
      changes: z.array(
        z.object({
          field: z.string(),
          value: z.object({
            metadata: z.object({ phone_number_id: z.string() }).optional(),
            contacts: z.array(z.object({ wa_id: z.string().optional(), profile: z.object({ name: z.string() }).optional() })).optional(),
            messages: z.array(esquemaMensaje).optional(),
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
