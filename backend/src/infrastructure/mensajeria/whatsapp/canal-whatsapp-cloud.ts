import type { CanalWhatsapp } from "../../../application/bot-whatsapp/puertos/canal-whatsapp.js";
import { ajustarLimites, esImagenAlmacen, type ImagenSaliente, type MensajeSaliente } from "../../../application/bot-whatsapp/mensajes/mensaje-saliente.js";
import { medirEtapaChat } from "../../observabilidad/contexto-medicion-chat.js";
import type { MediosWhatsapp } from "./medios-whatsapp.js";

export interface ConfigWhatsappCloud {
  /** Token de acceso permanente (usuario del sistema de Meta). */
  token: string;
  /** Ej. "v25.0" */
  versionApi: string;
  /** Solo para pruebas. */
  urlBase?: string;
  /** Prepara las fotos del almacén; sin él, los mensajes salen sin esas fotos. */
  medios?: MediosWhatsapp;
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
const MAXIMO_DESCARGA = 5 * 1024 * 1024;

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
    const ajustado = ajustarLimites(mensaje);
    try {
      return await this.publicar(phoneNumberId, para, ajustado);
    } catch (error) {
      // Una foto que Meta no acepta (o un id que ya venció) no debe dejar al cliente sin respuesta: se envía sin ella.
      const imagen = "imagen" in ajustado ? ajustado.imagen : undefined;
      if (!(error instanceof ErrorWhatsapp) || error.estadoHttp !== 400 || !esImagenAlmacen(imagen)) throw error;
      this.config.medios?.olvidar(phoneNumberId, imagen);
      const { imagen: _foto, ...sinImagen } = ajustado as Extract<MensajeSaliente, { imagen?: ImagenSaliente }>;
      return this.publicar(phoneNumberId, para, sinImagen);
    }
  }

  private async publicar(phoneNumberId: string, para: string, mensaje: MensajeSaliente): Promise<{ waMessageId: string | null }> {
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
            ...await this.cabecera(phoneNumberId, m.imagen),
            body: { text: m.cuerpo },
            ...(m.pie ? { footer: { text: m.pie } } : {}),
            action: { name: "cta_url", parameters: { display_text: m.textoBoton, url: m.url } },
          },
        };
      case "botones":
        return {
          type: "interactive",
          interactive: {
            type: "button",
            ...await this.cabecera(phoneNumberId, m.imagen),
            body: { text: m.cuerpo },
            ...(m.pie ? { footer: { text: m.pie } } : {}),
            action: {
              buttons: m.botones.map((b) => ({ type: "reply", reply: { id: b.id, title: b.titulo } })),
            },
          },
        };
      case "lista":
        return {
          type: "interactive",
          interactive: {
            type: "list",
            ...(m.encabezado ? { header: { type: "text", text: m.encabezado } } : {}),
            body: { text: m.cuerpo },
            ...(m.pie ? { footer: { text: m.pie } } : {}),
            action: {
              button: m.textoBoton,
              sections: m.secciones.map((s) => ({
                ...(s.titulo ? { title: s.titulo } : {}),
                rows: s.filas.map((f) => ({ id: f.id, title: f.titulo, ...(f.descripcion ? { description: f.descripcion } : {}) })),
              })),
            },
          },
        };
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

  /** Cabecera de imagen; vacía si no hay imagen o si la foto del almacén ya no existe. */
  private async cabecera(phoneNumberId: string, imagen?: ImagenSaliente): Promise<{ header?: unknown }> {
    if (!imagen) return {};
    const id = esImagenAlmacen(imagen)
      ? await this.config.medios?.idPara(phoneNumberId, imagen, (jpeg) => this.subirImagen(phoneNumberId, jpeg, "image/jpeg")) ?? null
      : await this.subirImagen(phoneNumberId, imagen, "image/png");
    return id ? { header: { type: "image", image: { id } } } : {};
  }

  /** Descarga una foto que mandó el cliente (hasta 5 MB, solo imágenes y solo desde los servidores de Meta). */
  async descargar(phoneNumberId: string, mediaId: string): Promise<{ datos: Uint8Array; tipo: string } | null> {
    if (!/^\d{1,40}$/.test(mediaId)) return null;
    const info = await this.pedir<{ url?: string; mime_type?: string; file_size?: number }>(
      `${mediaId}?phone_number_id=${encodeURIComponent(phoneNumberId)}`, { method: "GET" });
    if (!info.url || !info.mime_type?.startsWith("image/") || (info.file_size ?? 0) > MAXIMO_DESCARGA) return null;
    const url = new URL(info.url);
    if (url.protocol !== "https:" || !/(^|\.)(fbsbx\.com|whatsapp\.net|facebook\.com|fbcdn\.net)$/.test(url.hostname)) return null;
    const respuesta = await fetch(url, { headers: { Authorization: `Bearer ${this.config.token}` }, signal: AbortSignal.timeout(15_000), redirect: "error" });
    if (!respuesta.ok) return null;
    const datos = new Uint8Array(await respuesta.arrayBuffer());
    return datos.length && datos.length <= MAXIMO_DESCARGA ? { datos, tipo: info.mime_type } : null;
  }

  /** Sube la imagen a Meta y devuelve su id (así no hace falta publicarla en una URL). */
  private async subirImagen(phoneNumberId: string, datos: Uint8Array, tipo: "image/png" | "image/jpeg"): Promise<string> {
    const formulario = new FormData();
    formulario.append("messaging_product", "whatsapp");
    formulario.append("type", tipo);
    formulario.append("file", new Blob([new Uint8Array(datos)], { type: tipo }), tipo === "image/png" ? "tarjeta.png" : "foto.jpg");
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
