import type { CanalWhatsapp } from "../../../application/bot-whatsapp/puertos/canal-whatsapp.js";
import type { MensajeSaliente } from "../../../application/bot-whatsapp/mensajes/mensaje-saliente.js";
import { medirEtapaChat } from "../../observabilidad/contexto-medicion-chat.js";

export interface ConfigWhatsappCloud {
  /** Token de acceso permanente (usuario del sistema de Meta). */
  token: string;
  /** Ej. "v25.0" */
  versionApi: string;
  /** Solo para pruebas. */
  urlBase?: string;
}

/** Error devuelto por la API de WhatsApp (código de Meta incluido para diagnosticar). */
export class ErrorWhatsapp extends Error {
  constructor(
    readonly estadoHttp: number,
    readonly codigoMeta: number | null,
    readonly subcodigoMeta: number | null,
  ) {
    super(`WhatsApp respondió ${estadoHttp}${codigoMeta === null ? "" : ` (código ${codigoMeta})`}`);
    this.name = "ErrorWhatsapp";
  }
}

/** WhatsApp Cloud API de Meta. */
export class CanalWhatsappCloud implements CanalWhatsapp {
  private readonly base: string;

  constructor(private readonly config: ConfigWhatsappCloud) {
    this.base = `${config.urlBase ?? "https://graph.facebook.com"}/${config.versionApi}`;
  }

  async verificarNumero(phoneNumberId: string, numero: string): Promise<void> {
    const datos = await this.pedir<{ id?: string; display_phone_number?: string }>(
      `${phoneNumberId}?fields=id,display_phone_number`, { method: "GET" },
    );
    if (datos.id !== phoneNumberId || datos.display_phone_number?.replace(/\D/g, "") !== numero.replace(/\D/g, "")) {
      throw new ErrorWhatsapp(422, null, null);
    }
  }

  async verificarCuenta(wabaId: string, phoneNumberId: string): Promise<void> {
    let after: string | undefined;
    for (let pagina = 0; pagina < 5; pagina++) {
      const filtros = new URLSearchParams({ fields: "id", limit: "100", ...(after && { after }) });
      const respuesta = await this.pedir<{ data?: { id: string }[]; paging?: { next?: string; cursors?: { after?: string } } }>(
        `${wabaId}/phone_numbers?${filtros}`, { method: "GET" },
      );
      if (respuesta.data?.some((n) => n.id === phoneNumberId)) return;
      after = respuesta.paging?.next ? respuesta.paging.cursors?.after : undefined;
      if (!after) break;
    }
    throw new ErrorWhatsapp(422, null, null);
  }

  async enviar(phoneNumberId: string, para: string, mensaje: MensajeSaliente): Promise<{ waMessageId: string | null }> {
    const contenido = await this.armar(phoneNumberId, mensaje);
    const respuesta = await this.pedir<{ messages?: { id: string }[] }>(`${phoneNumberId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        ...(/^[A-Z]{2}\.[A-Za-z0-9]{1,126}$/.test(para) ? { recipient: para } : { to: para.replace(/^\+/, "") }),
        ...contenido,
      }),
    });
    return { waMessageId: respuesta.messages?.[0]?.id ?? null };
  }

  private async armar(phoneNumberId: string, m: MensajeSaliente): Promise<Record<string, unknown>> {
    switch (m.tipo) {
      case "texto":
        return { type: "text", text: { body: m.texto, preview_url: false } };
      case "enlace":
        return {
          type: "interactive",
          interactive: {
            type: "cta_url",
            body: { text: m.cuerpo },
            ...(m.pie ? { footer: { text: m.pie } } : {}),
            action: { name: "cta_url", parameters: { display_text: m.textoBoton, url: m.url } },
          },
        };
      case "botones": {
        const encabezado = m.imagen
          ? { header: { type: "image", image: { id: await this.subirImagen(phoneNumberId, m.imagen) } } }
          : {};
        return {
          type: "interactive",
          interactive: {
            type: "button",
            ...encabezado,
            body: { text: m.cuerpo },
            ...(m.pie ? { footer: { text: m.pie } } : {}),
            action: {
              buttons: m.botones.map((b) => ({ type: "reply", reply: { id: b.id, title: b.titulo.slice(0, 20) } })),
            },
          },
        };
      }
      case "plantilla":
        return {
          type: "template",
          template: {
            name: m.nombre,
            language: { code: m.idioma },
            components: [{ type: "body", parameters: m.parametros.map((text) => ({ type: "text", text })) }],
          },
        };
    }
  }

  /** Sube la imagen a Meta y devuelve su id (así no hace falta publicarla en una URL). */
  private async subirImagen(phoneNumberId: string, png: Uint8Array): Promise<string> {
    const formulario = new FormData();
    formulario.append("messaging_product", "whatsapp");
    formulario.append("type", "image/png");
    formulario.append("file", new Blob([new Uint8Array(png)], { type: "image/png" }), "tarjeta.png");
    const { id } = await this.pedir<{ id: string }>(`${phoneNumberId}/media`, { method: "POST", body: formulario });
    return id;
  }

  private async pedir<T>(ruta: string, init: RequestInit): Promise<T> {
    return medirEtapaChat("envio", () => this.peticion<T>(ruta, init));
  }

  private async peticion<T>(ruta: string, init: RequestInit): Promise<T> {
    const respuesta = await fetch(`${this.base}/${ruta}`, {
      ...init,
      headers: { ...init.headers, Authorization: `Bearer ${this.config.token}` },
      signal: AbortSignal.timeout(15_000),
      redirect: "error",
    });
    const cuerpo = (await respuesta.json().catch(() => null)) as ({ error?: { code?: unknown; error_subcode?: unknown } } & T) | null;
    if (!respuesta.ok) {
      // El texto de Graph puede contener datos del destinatario o de la solicitud.
      const { code, error_subcode } = cuerpo?.error ?? {};
      throw new ErrorWhatsapp(
        respuesta.status,
        typeof code === "number" ? code : null,
        typeof error_subcode === "number" ? error_subcode : null,
      );
    }
    if (!cuerpo) throw new ErrorWhatsapp(respuesta.status, null, null);
    return cuerpo;
  }
}
