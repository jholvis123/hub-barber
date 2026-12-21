import type { ConfiguracionAltaMeta } from "@bar/shared";

interface SdkMeta {
  init(opciones: { appId: string; version: string; autoLogAppEvents: false; xfbml: false }): void;
  login(callback: (respuesta: { authResponse?: { code?: string } }) => void, opciones: {
    config_id: string;
    response_type: "code";
    override_default_response_type: true;
    extras: { setup: object; featureType?: "whatsapp_business_app_onboarding"; sessionInfoVersion?: "3" };
  }): void;
}

type VentanaMeta = Window & { FB?: SdkMeta; fbAsyncInit?: () => void };
const origenesMeta = new Set(["https://www.facebook.com", "https://web.facebook.com"]);
let carga: Promise<SdkMeta> | undefined;

export function cargarMeta(config: ConfiguracionAltaMeta) {
  const ventana: VentanaMeta = window;
  carga ??= new Promise<SdkMeta>((resolve, reject) => {
    const script = document.createElement("script");
    const fallar = () => {
      clearTimeout(plazo);
      script.remove();
      delete ventana.fbAsyncInit;
      reject(new Error("No se pudo cargar la ventana oficial de Meta. Revisa si el navegador bloqueó el SDK."));
    };
    const plazo = window.setTimeout(fallar, 12_000);
    ventana.fbAsyncInit = () => {
      if (!ventana.FB) return fallar();
      clearTimeout(plazo);
      delete ventana.fbAsyncInit;
      ventana.FB.init({ appId: config.appId, version: config.version, autoLogAppEvents: false, xfbml: false });
      resolve(ventana.FB);
    };
    script.src = "https://connect.facebook.net/es_LA/sdk.js";
    script.async = true;
    script.crossOrigin = "anonymous";
    script.onerror = fallar;
    document.head.append(script);
  }).catch((error: unknown) => {
    carga = undefined;
    throw error;
  });
  return carga;
}

interface ActivosMeta {
  phoneNumberId?: string;
  wabaId: string;
  coexistencia: boolean;
}

let altaAbierta = false;

export function abrirAltaMeta(sdk: SdkMeta, config: ConfiguracionAltaMeta, coexistencia: boolean, signal: AbortSignal) {
  if (signal.aborted) return Promise.reject(new Error("La autorización se canceló."));
  if (altaAbierta) return Promise.reject(new Error("Ya tienes una autorización de Meta abierta en esta pestaña."));
  altaAbierta = true;
  return new Promise<ActivosMeta & { codigo: string }>((resolve, reject) => {
    let codigo: string | undefined;
    let activos: ActivosMeta | undefined;
    let terminada = false;
    const terminar = (error?: string) => {
      if (terminada) return;
      terminada = true;
      window.removeEventListener("message", recibir);
      signal.removeEventListener("abort", cancelar);
      clearTimeout(plazo);
      altaAbierta = false;
      if (error) reject(new Error(error));
      else if (codigo && activos) resolve({ ...activos, codigo });
    };
    const cancelar = () => terminar("La autorización se canceló.");
    const plazo = window.setTimeout(() => terminar("No se recibió la autorización completa. En la ventana de Meta, pulsa Finalizar."), 25 * 60_000);
    const recibir = (evento: MessageEvent<unknown>) => {
      if (!evento.isTrusted || !origenesMeta.has(evento.origin) || typeof evento.data !== "string" || evento.data.length > 16_384) return;
      try {
        const mensaje = JSON.parse(evento.data);
        if (mensaje?.type !== "WA_EMBEDDED_SIGNUP") return;
        if (mensaje.event === "CANCEL" || mensaje.event === "ERROR") {
          terminar(mensaje.event === "CANCEL" ? "La autorización se canceló." : "Meta reportó un error durante la autorización.");
          return;
        }
        const esperado = coexistencia ? "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING" : "FINISH";
        if (mensaje.event !== esperado) return;
        const { phone_number_id, waba_id } = mensaje.data ?? {};
        const numeroValido = typeof phone_number_id === "string" && /^\d{5,32}$/.test(phone_number_id);
        if ((!numeroValido && (!coexistencia || phone_number_id !== undefined)) ||
            typeof waba_id !== "string" || !/^\d{5,32}$/.test(waba_id)) {
          terminar("Meta no devolvió una cuenta y un número seleccionados.");
          return;
        }
        activos = { phoneNumberId: numeroValido ? phone_number_id : undefined, wabaId: waba_id, coexistencia };
        if (codigo) terminar();
      } catch { /* Otros mensajes de Meta no pertenecen al flujo. */ }
    };
    window.addEventListener("message", recibir);
    signal.addEventListener("abort", cancelar, { once: true });
    try {
      sdk.login((respuesta) => {
        if (terminada) return;
        codigo = respuesta?.authResponse?.code;
        if (!codigo) terminar("Meta no entregó un código. Abre de nuevo la ventana y pulsa Finalizar.");
        else if (activos) terminar();
      }, {
        config_id: config.configId, response_type: "code", override_default_response_type: true,
        extras: { setup: {}, ...(coexistencia ? { featureType: "whatsapp_business_app_onboarding", sessionInfoVersion: "3" } : {}) },
      });
    } catch {
      terminar("No se pudo abrir la ventana oficial de Meta.");
    }
  });
}
