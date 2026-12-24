import { RenderizadorTarjetaRedesSatori } from "../../infrastructure/tarjetas/tarjeta-redes.js";
import { AltaWhatsapp } from "../../application/bot-whatsapp/casos/alta-whatsapp.js";
import type { Reloj } from "../../application/compartido/puertos/reloj.js";
import type { Entorno } from "../../infrastructure/configuracion/entorno.js";
import { AltaMetaHttp } from "../../infrastructure/mensajeria/whatsapp/alta-meta-http.js";
import type { ConexionesWhatsappPrisma } from "../../infrastructure/persistencia/bot-whatsapp/conexiones-whatsapp-prisma.js";
import { IntentosAltaWhatsappPrisma } from "../../infrastructure/persistencia/bot-whatsapp/intentos-alta-whatsapp-prisma.js";
import type { BaseDatos } from "../../infrastructure/persistencia/prisma.js";
import type { CifradoTokenWhatsapp } from "../../infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";
import { PlantillasWhatsapp } from "../../application/bot-whatsapp/casos/plantillas-whatsapp.js";
import { SincronizarCoexistencia } from "../../application/bot-whatsapp/casos/sincronizar-coexistencia.js";
import { SincronizacionCoexPrisma } from "../../infrastructure/persistencia/bot-whatsapp/sincronizacion-coex-prisma.js";

export function componerAltaWhatsapp(e: Entorno, db: BaseDatos, conexiones: ConexionesWhatsappPrisma, reloj: Reloj, cifrado?: CifradoTokenWhatsapp) {
  const origen = new URL(e.URL_PANEL_ADMIN).origin;
  const pendientes = [
    !e.WHATSAPP_SIGNUP_HABILITADO && "Habilitación de Embedded Signup tras la configuración y revisión en Meta",
    (!e.WHATSAPP_SIGNUP_APP_ID || !e.WHATSAPP_SIGNUP_CONFIG_ID) && "ID de app y configuración de Facebook Login for Business v4",
    (!e.WHATSAPP_APP_SECRET || !e.WHATSAPP_SIGNUP_TOKEN_DEPURACION) && "Credenciales de la aplicación de Meta",
    !e.WHATSAPP_SIGNUP_CLAVE && "Clave de cifrado de credenciales",
    !e.WHATSAPP_TOKEN_VERIFICACION && "Verificación del webhook de Meta",
    !origen.startsWith("https://") && "Origen HTTPS autorizado para el panel",
  ].filter((mensaje): mensaje is string => !!mensaje);
  const servicioMeta = e.WHATSAPP_SIGNUP_APP_ID && e.WHATSAPP_APP_SECRET
    ? new AltaMetaHttp({ appId: e.WHATSAPP_SIGNUP_APP_ID, appSecret: e.WHATSAPP_APP_SECRET,
      version: e.WHATSAPP_VERSION_API, tokenDepuracion: e.WHATSAPP_SIGNUP_TOKEN_DEPURACION,
      callback: new URL("/api/whatsapp/webhook", e.URL_FRONTEND).href })
    : null;
  const servicio = servicioMeta ? new AltaWhatsapp(servicioMeta, new IntentosAltaWhatsappPrisma(db, cifrado), conexiones, reloj) : null;
  return {
    servicio, origen, pendientes, plantillas: servicioMeta
      ? new PlantillasWhatsapp(servicioMeta, conexiones, { tarjeta: new RenderizadorTarjetaRedesSatori(), urlFrontend: e.URL_FRONTEND }) : null,
    sincronizacion: servicioMeta ? new SincronizarCoexistencia(servicioMeta, new SincronizacionCoexPrisma(db),
      conexiones.tokenActivo.bind(conexiones), reloj) : null,
    configuracion: !pendientes.length && servicio ? {
      appId: e.WHATSAPP_SIGNUP_APP_ID, configId: e.WHATSAPP_SIGNUP_CONFIG_ID,
      version: e.WHATSAPP_VERSION_API, coexistencia: e.WHATSAPP_COEXISTENCIA_HABILITADA,
    } : null,
  };
}

