import { z } from "zod";
import type { AutorizacionWhatsapp, AutorizadorWhatsapp, FlowWhatsapp } from "../../../application/bot-whatsapp/puertos/alta-whatsapp.js";
import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";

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
});
const numeros = z.object({ data: z.array(z.object({ id })),
  paging: z.object({ next: z.string().optional(), cursors: z.object({ after: z.string().max(2048) }).optional() }).optional(),
});
const exito = z.object({ success: z.literal(true) });

export class AltaMetaHttp implements AutorizadorWhatsapp {
  constructor(private readonly config: { appId: string; appSecret: string; version: string; tokenDepuracion: string }) {}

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
      throw new ErrorReglaNegocio(`Meta no confirmó ${paso}. Revisa los permisos, la aprobación de la app y el estado de la cuenta en Meta.`);
    }
    return resultado.data;
  }

  async autorizar(codigo: string, flujo: FlowWhatsapp, ahora: Date): Promise<AutorizacionWhatsapp> {
    const { appId, appSecret, tokenDepuracion } = this.config;
    const { access_token } = await this.pedir("intercambiar el código", "oauth/access_token", token, {
      parametros: { client_id: appId, client_secret: appSecret, code: codigo },
    });
    const { data } = await this.pedir("validar la autorización", "debug_token", depuracion, {
      parametros: { input_token: access_token }, token: tokenDepuracion,
    });
    const permisos = ["whatsapp_business_management", "whatsapp_business_messaging"];
    if (!data.is_valid || data.app_id !== appId || !permisos.every((scope) =>
      data.scopes.includes(scope) && data.granular_scopes.some((p) => p.scope === scope && p.target_ids?.includes(flujo.wabaId)))) {
      throw new ErrorReglaNegocio("La autorización de Meta no incluye la cuenta de WhatsApp seleccionada y ambos permisos requeridos.");
    }
    const vencimientos = [data.expires_at, data.data_access_expires_at].filter((n): n is number => !!n);
    const expiraEn = vencimientos.length ? new Date(Math.min(...vencimientos) * 1000) : null;
    if (expiraEn && expiraEn <= ahora) throw new ErrorReglaNegocio("La autorización de Meta ya venció.");

    await this.verificarPertenencia(flujo, access_token);
    const numero = await this.pedir("verificar el estado del número", flujo.phoneNumberId, numeroMeta, {
      token: access_token, parametros: { fields: "id,display_phone_number,platform_type,status,is_on_biz_app" },
    });
    if (numero.id !== flujo.phoneNumberId || numero.platform_type === "ON_PREMISE") {
      throw new ErrorReglaNegocio("Meta no confirmó un número compatible con el alta de Cloud API.");
    }
    const coexistencia = numero.is_on_biz_app === true && numero.platform_type === "CLOUD_API";
    if (flujo.coexistencia !== coexistencia || (numero.is_on_biz_app === true && !coexistencia)) {
      throw new ErrorReglaNegocio("Meta no confirmó el modo de coexistencia seleccionado.");
    }
    const telefono = `+${numero.display_phone_number.replace(/\D/g, "")}`;
    if (!/^\+[1-9]\d{7,14}$/.test(telefono)) throw new ErrorReglaNegocio("Meta no devolvió un número internacional válido.");
    return {
      wabaId: flujo.wabaId, phoneNumberId: numero.id, numero: telefono, expiraEn, token: access_token,
      coexistencia, registrada: coexistencia || numero.status === "CONNECTED",
    };
  }

  private async verificarPertenencia(flujo: FlowWhatsapp, token: string) {
    const parametros: Record<string, string> = { fields: "id", limit: "100" };
    for (let pagina = 0; pagina < 5; pagina++) {
      const { data, paging } = await this.pedir("validar el número", `${flujo.wabaId}/phone_numbers`, numeros, { token, parametros });
      if (data.some((numero) => numero.id === flujo.phoneNumberId)) return;
      if (!paging?.next || !paging.cursors) break;
      parametros.after = paging.cursors.after;
    }
    throw new ErrorReglaNegocio("El número seleccionado no se pudo verificar dentro de la cuenta autorizada.");
  }

  async activar(datos: AutorizacionWhatsapp, pin?: string) {
    await this.pedir("suscribir la cuenta al webhook", `${datos.wabaId}/subscribed_apps`, exito, { token: datos.token, metodo: "POST" });
    if (!datos.registrada) {
      await this.pedir("registrar el número", `${datos.phoneNumberId}/register`, exito, {
        token: datos.token, metodo: "POST", cuerpo: { messaging_product: "whatsapp", pin },
      });
    }
  }

  async desuscribir(wabaId: string, token: string) {
    await this.pedir("retirar la suscripción al webhook", `${wabaId}/subscribed_apps`, exito, { token, metodo: "DELETE" });
  }
}
