import { z } from "zod";
import type { AutorizacionWhatsapp, AutorizadorWhatsapp, FlowWhatsapp, SeleccionWhatsapp } from "../../../application/bot-whatsapp/puertos/alta-whatsapp.js";
import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { CatalogoPlantillasMeta, DatosNuevaPlantilla } from "../../../application/bot-whatsapp/casos/plantillas-whatsapp.js";
import type { MetaSincronizacion, TipoSincronizacion } from "../../../application/bot-whatsapp/puertos/sincronizacion-coex.js";

const id = z.string().regex(/^\d{5,32}$/);
const token = z.object({ access_token: z.string().min(1) });
const depuracion = z.object({ data: z.object({
  app_id: id, is_valid: z.boolean(), scopes: z.array(z.string()),
  granular_scopes: z.array(z.object({ scope: z.string(), target_ids: z.array(id).optional() })),
  expires_at: z.number().int().nonnegative().optional(),
  data_access_expires_at: z.number().int().nonnegative().optional(),
}) });
const numeroMeta = z.object({
  id, display_phone_number: z.string(), platform_type: z.string().optional(),
  status: z.string().optional(), is_on_biz_app: z.boolean().optional(),
  webhook_configuration: z.object({
    phone_number: z.string().nullish(), whatsapp_business_account: z.string().nullish(), application: z.string().nullish(),
  }).nullish(),
});
const numeros = z.object({ data: z.array(z.object({ id })),
  paging: z.object({ next: z.string().optional(), cursors: z.object({ after: z.string().max(2048) }).optional() }).optional(),
});
const exito = z.object({ success: z.literal(true) });
const suscripciones = z.object({
  data: z.array(z.object({ whatsapp_business_api_data: z.object({ id }), override_callback_uri: z.string().nullish() })),
  paging: numeros.shape.paging,
});
const plantillasMeta = z.object({
  data: z.array(z.object({ name: z.string(), language: z.string(), status: z.string(), category: z.string(),
    parameter_format: z.string().optional(),
    components: z.array(z.object({ type: z.string(), text: z.string().optional(), format: z.string().optional(),
      buttons: z.array(z.object({ type: z.string(), text: z.string().optional(), url: z.string().optional() })).optional() })).optional() })),
  paging: numeros.shape.paging,
});

type ComponenteMeta = { type: string; text?: string; format?: string; buttons?: { type: string; text?: string; url?: string }[] };

/** Imagen arriba, cuerpo con {{1}} y {{2}}, y botones: dos enlaces con final variable y «No recibir más». */
function formaRedes(componentes: ComponenteMeta[], formato: string | undefined, campos: number[]): boolean {
  const tipos = componentes.map((c) => c.type);
  const botones = componentes.find((c) => c.type === "BUTTONS")?.buttons ?? [];
  return formato !== "NAMED" && tipos.join() === "HEADER,BODY,BUTTONS"
    && componentes[0]?.format === "IMAGE" && campos.join() === "1,2"
    && botones.length === 3 && botones.slice(0, 2).every((b) => b.type === "URL" && /^https:\/\/[^{}]+\{\{1\}\}$/.test(b.url ?? ""))
    && botones[2]?.type === "QUICK_REPLY";
}

export class AltaMetaHttp implements AutorizadorWhatsapp, CatalogoPlantillasMeta, MetaSincronizacion {
  constructor(private readonly config: { appId: string; appSecret: string; version: string; tokenDepuracion: string; callback?: string }) {}

  private async pedir<T>(paso: string, ruta: string, esquema: z.ZodType<T>, opciones: {
    parametros?: Record<string, string>; token?: string; metodo?: "GET" | "POST" | "DELETE"; cuerpo?: object;
  } = {}): Promise<T> {
    const url = new URL(`https://graph.facebook.com/${this.config.version}/${ruta}`);
    url.search = new URLSearchParams(opciones.parametros).toString();
    const headers = new Headers({ Accept: "application/json" });
    if (opciones.token) headers.set("Authorization", `Bearer ${opciones.token}`);
    if (opciones.cuerpo) headers.set("Content-Type", "application/json");
    let respuesta: Response;
    let datos: unknown;
    try {
      respuesta = await fetch(url, {
        method: opciones.metodo ?? "GET", headers, body: opciones.cuerpo && JSON.stringify(opciones.cuerpo),
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(3500),
      });
      datos = await respuesta.json();
    } catch {
      throw new ErrorReglaNegocio(`No se pudo ${paso} en Meta. Vuelve a intentar.`);
    }
    const resultado = esquema.safeParse(datos);
    if (!respuesta.ok || !resultado.success) {
      const codigo = z.object({ error: z.object({ code: z.number().int() }) }).safeParse(datos).data?.error.code;
      if (codigo === 190) throw new ErrorReglaNegocio("Meta rechazó una autorización vencida o revocada. Abre otra vez la ventana de Meta.");
      if (codigo === 200 || codigo === 10) throw new ErrorReglaNegocio(`Meta no concedió permisos para ${paso}. Comprueba los permisos de la cuenta y el acceso avanzado de HUB-BARBER.`);
      if (respuesta.status === 429) throw new ErrorReglaNegocio("Meta limitó temporalmente las solicitudes. Espera antes de volver a intentar.");
      throw new ErrorReglaNegocio(`Meta no confirmó ${paso}. Revisa los permisos, la aprobación de la app y el estado de la cuenta en Meta.`);
    }
    return resultado.data;
  }

  async autorizar(codigo: string, seleccion: SeleccionWhatsapp, ahora: Date): Promise<AutorizacionWhatsapp> {
    const { appId, appSecret } = this.config;
    const { access_token } = await this.pedir("intercambiar el código", "oauth/access_token", token, {
      parametros: { client_id: appId, client_secret: appSecret, code: codigo },
    });
    const expiraEn = await this.validarToken(seleccion.wabaId, access_token, ahora);
    const phoneNumberId = await this.verificarPertenencia(seleccion, access_token);
    const flujo = { ...seleccion, phoneNumberId };
    const numero = await this.leerNumero(flujo, access_token);
    const telefono = `+${numero.display_phone_number.replace(/\D/g, "")}`;
    if (!/^\+[1-9]\d{7,14}$/.test(telefono)) throw new ErrorReglaNegocio("Meta no devolvió un número internacional válido.");
    return {
      wabaId: flujo.wabaId, phoneNumberId: numero.id, numero: telefono, expiraEn, token: access_token,
      coexistencia: flujo.coexistencia, registrada: this.conectado(numero),
    };
  }

  private async validarToken(wabaId: string, token: string, ahora: Date) {
    const { data } = await this.pedir("validar la autorización", "debug_token", depuracion, {
      parametros: { input_token: token }, token: this.config.tokenDepuracion,
    });
    const permisos = ["whatsapp_business_management", "whatsapp_business_messaging"];
    if (!data.is_valid || data.app_id !== this.config.appId || !permisos.every((scope) =>
      data.scopes.includes(scope) && data.granular_scopes.some((p) => p.scope === scope && p.target_ids?.includes(wabaId)))) {
      throw new ErrorReglaNegocio("La autorización de Meta no incluye la cuenta de WhatsApp seleccionada y ambos permisos requeridos.");
    }
    const vencimientos = [data.expires_at, data.data_access_expires_at].filter((n): n is number => !!n);
    const expiraEn = vencimientos.length ? new Date(Math.min(...vencimientos) * 1000) : null;
    if (expiraEn && expiraEn <= ahora) throw new ErrorReglaNegocio("La autorización de Meta ya venció.");
    return expiraEn;
  }

  private async leerNumero(flujo: FlowWhatsapp, token: string, paraWebhook = false) {
    const numero = await this.pedir("verificar el estado del número", flujo.phoneNumberId, numeroMeta, {
      token, parametros: { fields: `id,display_phone_number,platform_type,status,is_on_biz_app${paraWebhook ? ",webhook_configuration" : ""}` },
    });
    if (numero.id !== flujo.phoneNumberId || numero.platform_type === "ON_PREMISE") {
      throw new ErrorReglaNegocio("Meta no confirmó un número compatible con el alta de Cloud API.");
    }
    const coexistencia = numero.is_on_biz_app === true && numero.platform_type === "CLOUD_API";
    if (flujo.coexistencia !== coexistencia || (numero.is_on_biz_app === true && !coexistencia)) {
      throw new ErrorReglaNegocio("Meta no confirmó el modo de coexistencia seleccionado.");
    }
    return numero;
  }

  private conectado(numero: z.infer<typeof numeroMeta>) {
    return numero.platform_type === "CLOUD_API" && (numero.status === "CONNECTED" || numero.is_on_biz_app === true);
  }

  private async verificarPertenencia(flujo: SeleccionWhatsapp, token: string) {
    const parametros: Record<string, string> = { fields: "id", limit: "100" };
    if (flujo.coexistencia && !flujo.phoneNumberId) {
      const { data, paging } = await this.pedir("validar el número", `${flujo.wabaId}/phone_numbers`, numeros, { token, parametros });
      if (data.length === 1 && !paging?.next) return data[0]!.id;
      throw new ErrorReglaNegocio("Meta no identificó un número único para la coexistencia. No se vinculó ningún número.");
    }
    for (let pagina = 0; pagina < 5; pagina++) {
      const { data, paging } = await this.pedir("validar el número", `${flujo.wabaId}/phone_numbers`, numeros, { token, parametros });
      const seleccionado = data.find((numero) => numero.id === flujo.phoneNumberId);
      if (seleccionado) return seleccionado.id;
      if (!paging?.next || !paging.cursors) break;
      parametros.after = paging.cursors.after;
    }
    throw new ErrorReglaNegocio("El número seleccionado no se pudo verificar dentro de la cuenta autorizada.");
  }

  async activar(datos: AutorizacionWhatsapp, pin?: string) {
    const token = datos.token;
    let numero = await this.leerNumero(datos, token, true);
    if (!this.conectado(numero)) {
      if (datos.coexistencia) throw new ErrorReglaNegocio("Meta aún no confirma Cloud API para la aplicación WhatsApp Business.");
      if (!pin) return "pin-requerido" as const;
      await this.pedir("registrar el número", `${datos.phoneNumberId}/register`, exito, {
        token, metodo: "POST", cuerpo: { messaging_product: "whatsapp", pin },
      });
      numero = await this.leerNumero(datos, token, true);
      if (!this.conectado(numero)) throw new ErrorReglaNegocio("Meta todavía no confirma el registro. Reintenta la comprobación.");
    }
    let suscripcion = await this.buscarSuscripcion(datos.wabaId, token);
    this.validarCallback(numero, suscripcion);
    if (!suscripcion) {
      await this.pedir("suscribir la cuenta al webhook", `${datos.wabaId}/subscribed_apps`, exito, { token, metodo: "POST" });
      suscripcion = await this.buscarSuscripcion(datos.wabaId, token);
    }
    if (!suscripcion) throw new ErrorReglaNegocio("La app aún no figura en las suscripciones de la cuenta. Reintenta la comprobación.");
    this.validarCallback(numero, suscripcion);
    return "verificada" as const;
  }

  async comprobar(flujo: FlowWhatsapp, token: string, ahora: Date) {
    await this.validarToken(flujo.wabaId, token, ahora);
    await this.verificarPertenencia(flujo, token);
    const numero = await this.leerNumero(flujo, token, true);
    if (!this.conectado(numero)) throw new ErrorReglaNegocio("El número todavía no está conectado a Cloud API en Meta.");
    const suscripcion = await this.buscarSuscripcion(flujo.wabaId, token);
    if (!suscripcion) throw new ErrorReglaNegocio("La app no está suscrita al webhook de esta cuenta. Reconecta desde el panel.");
    this.validarCallback(numero, suscripcion);
  }

  private async buscarSuscripcion(wabaId: string, token: string) {
    const parametros: Record<string, string> = { limit: "100" };
    for (let pagina = 0; pagina < 5; pagina++) {
      const { data, paging } = await this.pedir("comprobar la suscripción de la app", `${wabaId}/subscribed_apps`, suscripciones, { token, parametros });
      const actual = data.find((app) => app.whatsapp_business_api_data.id === this.config.appId);
      if (actual) return actual;
      if (!paging?.next) return null;
      if (!paging.cursors) break;
      parametros.after = paging.cursors.after;
    }
    throw new ErrorReglaNegocio("No se pudo comprobar toda la lista de suscripciones en Meta.");
  }

  private validarCallback(numero: z.infer<typeof numeroMeta>, suscripcion: z.infer<typeof suscripciones>["data"][number] | null) {
    const cfg = numero.webhook_configuration;
    const efectivo = cfg?.phone_number || suscripcion?.override_callback_uri || cfg?.whatsapp_business_account || cfg?.application;
    if (efectivo && this.config.callback && efectivo !== this.config.callback) {
      throw new ErrorReglaNegocio("Meta dirige los eventos a otro webhook. Revisa el callback del número o la cuenta antes de reconectar.");
    }
  }

  async desuscribir(wabaId: string, token: string, phoneNumberId: string) {
    const actual = await this.buscarSuscripcion(wabaId, token);
    if (!actual) return "desconectada" as const;
    const { data, paging } = await this.pedir("comprobar si la cuenta tiene otros números", `${wabaId}/phone_numbers`, numeros, {
      token, parametros: { fields: "id", limit: "2" },
    });
    if (paging?.next || data.some((numero) => numero.id !== phoneNumberId)) return "compartida" as const;
    if (data.length !== 1) throw new ErrorReglaNegocio("Meta no confirmó que la suscripción corresponde a un único número.");
    await this.pedir("retirar la suscripción al webhook", `${wabaId}/subscribed_apps`, exito, { token, metodo: "DELETE" });
    return "desconectada" as const;
  }

  async listarPlantillas(wabaId: string, token: string, opciones: { nombre?: string; desde?: string } = {}) {
    const { data, paging } = await this.pedir("consultar las plantillas", `${wabaId}/message_templates`, plantillasMeta, {
      token, parametros: {
        fields: "name,language,status,category,components,parameter_format", limit: "100",
        ...(opciones.nombre && { name: opciones.nombre }), ...(opciones.desde && { after: opciones.desde }),
      },
    });
    return { proxima: paging?.next ? paging.cursors?.after ?? null : null, plantillas: data.map((p) => {
      const cuerpos = p.components?.filter((c) => c.type === "BODY") ?? [];
      const campos = [...new Set(Array.from(cuerpos[0]?.text?.matchAll(/\{\{([^}]+)\}\}/g) ?? [], (m) => m[1]))].map(Number).sort((a, b) => a - b);
      const compatible = p.parameter_format !== "NAMED" && cuerpos.length === 1 &&
        p.components?.every((c) => c.type === "BODY" || (c.type === "FOOTER" && !c.text?.includes("{{"))) &&
        campos.every((n, i) => n === i + 1);
      const forma = formaRedes(p.components ?? [], p.parameter_format, campos) ? "redes" as const : undefined;
      return { nombre: p.name, idioma: p.language, estado: p.status, categoria: p.category,
        parametros: compatible || forma ? campos.length : null, ...(forma && { forma }) };
    }) };
  }

  async crearPlantilla(wabaId: string, token: string, datos: DatosNuevaPlantilla) {
    const cuerpo = { type: "BODY", text: datos.texto, example: { body_text: [datos.ejemplos] } };
    const m = datos.marketing;
    const components = m
      ? [
        { type: "HEADER", format: "IMAGE", example: { header_handle: [await this.subirEjemplo(token, m.imagen)] } },
        cuerpo,
        { type: "BUTTONS", buttons: m.botones.map((b) => b.tipo === "url"
          ? { type: "URL", text: b.texto, url: `${m.urlBase}{{1}}`, example: [`${m.urlBase}${b.ejemplo}`] }
          : { type: "QUICK_REPLY", text: b.texto }) },
      ]
      : [cuerpo];
    const resultado = await this.pedir("enviar la plantilla a revisión", `${wabaId}/message_templates`, z.object({ status: z.string() }), {
      token, metodo: "POST", cuerpo: { name: datos.nombre, language: datos.idioma, category: m ? "MARKETING" : "UTILITY",
        parameter_format: "POSITIONAL", components },
    });
    return { estado: resultado.status };
  }

  /** La imagen de ejemplo de una cabecera se sube con la API de subidas reanudables; Meta devuelve un «handle». */
  private async subirEjemplo(token: string, png: Uint8Array): Promise<string> {
    const sesion = await this.pedir("preparar la imagen de ejemplo", `${this.config.appId}/uploads`, z.object({ id: z.string().startsWith("upload:") }), {
      token, metodo: "POST", parametros: { file_length: String(png.byteLength), file_type: "image/png", file_name: "tarjeta-redes.png" },
    });
    let datos: unknown;
    try {
      const respuesta = await fetch(`https://graph.facebook.com/${this.config.version}/${sesion.id}`, {
        method: "POST", headers: { Authorization: `OAuth ${token}`, file_offset: "0" }, body: new Uint8Array(png),
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(15_000),
      });
      datos = respuesta.ok ? await respuesta.json() : null;
    } catch {
      datos = null;
    }
    const handle = z.object({ h: z.string().min(1) }).safeParse(datos).data?.h;
    if (!handle) throw new ErrorReglaNegocio("No se pudo subir la imagen de ejemplo a Meta. Vuelve a intentar.");
    return handle;
  }

  async solicitarDatos(phoneNumberId: string, token: string, tipo: TipoSincronizacion) {
    const datos = await this.pedir("iniciar la sincronización", `${phoneNumberId}/smb_app_data`, z.object({ request_id: z.string().max(256) }), {
      token, metodo: "POST", cuerpo: { messaging_product: "whatsapp", sync_type: tipo === "historial" ? "history" : "smb_app_state_sync" },
    });
    return datos.request_id;
  }
}
