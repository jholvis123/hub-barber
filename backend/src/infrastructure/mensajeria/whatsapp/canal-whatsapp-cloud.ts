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
  private readonly subidas = new WeakMap<Uint8Array, Map<string, Promise<string>>>();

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

  async descargarNotaVoz(phoneNumberId: string, audioId: string): Promise<Buffer | undefined> {
    if (!/^\d{5,32}$/.test(audioId) || !/^\d{5,32}$/.test(phoneNumberId)) return;
    const maximo = 4 * 1024 * 1024;
    const metadata = await this.pedir<{ id?: string; url?: string; mime_type?: string; file_size?: number | string }>(
      `${audioId}?phone_number_id=${phoneNumberId}`, { method: "GET", signal: AbortSignal.timeout(3500) });
    const tamano = Number(metadata.file_size);
    if ((metadata.id !== undefined && metadata.id !== audioId) || !metadata.url || metadata.mime_type?.split(";")[0]?.trim().toLowerCase() !== "audio/ogg" ||
      !Number.isInteger(tamano) || tamano < 1 || tamano > maximo) return;
    const url = new URL(metadata.url);
    if (url.origin !== "https://lookaside.fbsbx.com" || url.username || url.password) return;
    const respuesta = await fetch(url, { headers: { Authorization: `Bearer ${this.config.token}` },
      redirect: "error", signal: AbortSignal.timeout(4500) });
    const tipo = respuesta.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
    if (!respuesta.ok || !respuesta.body || (tipo && tipo !== "application/octet-stream" && tipo !== "audio/ogg")) {
      await respuesta.body?.cancel();
      return;
    }
    const datos = await this.leerMedio(respuesta.body, tamano);
    return datos?.length === tamano ? datos : undefined;
  }

  private async leerMedio(cuerpo: ReadableStream<Uint8Array>, limite: number): Promise<Buffer | undefined> {
    const lector = cuerpo.getReader();
    const partes: Uint8Array[] = [];
    let bytes = 0;
    try {
      for (;;) {
        const parte = await lector.read();
        if (parte.done) break;
        bytes += parte.value.byteLength;
        if (bytes > limite) return;
        partes.push(parte.value);
      }
      return bytes ? Buffer.concat(partes, bytes) : undefined;
    } finally {
      await lector.cancel().catch(() => {});
    }
  }

  async enviar(phoneNumberId: string, para: string, mensaje: MensajeSaliente): Promise<{ waMessageId: string | null }> {
    const ajustado = ajustarLimites(mensaje);
    try {
      return await this.publicar(phoneNumberId, para, ajustado);
    } catch (error) {
      // Una foto que Meta no acepta (o un id que ya venció) no debe dejar al cliente sin respuesta: se envía sin ella.
      const imagen = "imagen" in ajustado ? ajustado.imagen : undefined;
      if (!(error instanceof ErrorWhatsapp) || error.estadoHttp !== 400 || !imagen) throw error;
      if (esImagenAlmacen(imagen)) this.config.medios?.olvidar(phoneNumberId, imagen);
      if (ajustado.tipo === "imagen") return this.publicar(phoneNumberId, para, { tipo: "texto", texto: ajustado.cuerpo });
      if (ajustado.tipo !== "enlace" && ajustado.tipo !== "botones") throw error;
      const { imagen: _foto, ...sinImagen } = ajustado;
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
      case "imagen": {
        const id = await this.idImagen(phoneNumberId, m.imagen).catch(() => null);
        return id ? { type: "image", image: { id, caption: m.cuerpo } }
          : { type: "text", text: { body: m.cuerpo, preview_url: false } };
      }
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
      case "plantilla": {
        // Sin la imagen, una plantilla con cabecera de imagen es rechazada: mejor fallar que mandarla rota.
        const imagen = m.imagen ? await this.idImagen(phoneNumberId, m.imagen) : null;
        if (m.imagen && !imagen) throw new Error("No se pudo subir la imagen de la plantilla");
        return {
          type: "template",
          template: {
            name: m.nombre,
            language: { code: m.idioma },
            components: [
              ...(imagen ? [{ type: "header", parameters: [{ type: "image", image: { id: imagen } }] }] : []),
              { type: "body", parameters: m.parametros.map((text) => ({ type: "text", text })) },
              ...(m.botones ?? []).map((b, index) => b.tipo === "url"
                ? { type: "button", sub_type: "url", index: String(index), parameters: [{ type: "text", text: b.sufijo }] }
                : { type: "button", sub_type: "quick_reply", index: String(index), parameters: [{ type: "payload", payload: b.id }] }),
            ],
          },
        };
      }
    }
  }

  /** Cabecera de imagen; vacía si no hay imagen o si la foto del almacén ya no existe. */
  private async cabecera(phoneNumberId: string, imagen?: ImagenSaliente): Promise<{ header?: unknown }> {
    if (!imagen) return {};
    const id = await this.idImagen(phoneNumberId, imagen);
    return id ? { header: { type: "image", image: { id } } } : {};
  }

  private async idImagen(phoneNumberId: string, imagen: ImagenSaliente) {
    return esImagenAlmacen(imagen)
      ? await this.config.medios?.idPara(phoneNumberId, imagen, (jpeg) => this.subirImagen(phoneNumberId, jpeg, "image/jpeg")).catch(() => null) ?? null
      : this.subirPng(phoneNumberId, imagen);
  }

  /** La misma tarjeta enviada a muchos clientes (el recordatorio del mes) se sube una sola vez. */
  private subirPng(phoneNumberId: string, datos: Uint8Array): Promise<string> {
    let porNumero = this.subidas.get(datos);
    if (!porNumero) this.subidas.set(datos, porNumero = new Map());
    let id = porNumero.get(phoneNumberId);
    if (!id) {
      porNumero.set(phoneNumberId, id = this.subirImagen(phoneNumberId, datos, "image/png"));
      id.catch(() => porNumero!.delete(phoneNumberId));
    }
    return id;
  }

  /** Descarga una foto que mandó el cliente (hasta 5 MB, solo imágenes y solo desde los servidores de Meta). */
  async descargar(phoneNumberId: string, mediaId: string): Promise<{ datos: Uint8Array; tipo: string } | null> {
    if (!/^\d{1,40}$/.test(mediaId) || !/^\d{5,32}$/.test(phoneNumberId)) return null;
    const info = await this.pedir<{ url?: string; mime_type?: string; file_size?: number }>(
      `${mediaId}?phone_number_id=${encodeURIComponent(phoneNumberId)}`, { method: "GET" });
    if (!info.url || !info.mime_type?.startsWith("image/") || (info.file_size ?? 0) > MAXIMO_DESCARGA) return null;
    const url = new URL(info.url);
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
      !/(^|\.)(fbsbx\.com|whatsapp\.net|facebook\.com|fbcdn\.net)$/.test(url.hostname)) return null;
    const respuesta = await fetch(url, { headers: { Authorization: `Bearer ${this.config.token}` }, signal: AbortSignal.timeout(15_000), redirect: "error" });
    if (!respuesta.ok || !respuesta.body || !respuesta.headers.get("content-type")?.startsWith("image/")) {
      await respuesta.body?.cancel();
      return null;
    }
    const datos = await this.leerMedio(respuesta.body, MAXIMO_DESCARGA);
    return datos ? { datos, tipo: info.mime_type } : null;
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
      signal: init.signal ?? AbortSignal.timeout(15_000),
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
