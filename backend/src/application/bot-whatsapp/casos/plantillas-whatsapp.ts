import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { ConfigMensajeria } from "../puertos/config-mensajeria.js";
import type { RenderizadorTarjetaRedes } from "../../tarjetas/puertos/renderizador-tarjeta-redes.js";

export const USOS_PLANTILLA = ["confirmacion", "recordatorio", "cancelacion", "equipo", "cierreCaja", "sellos", "redes"] as const;
export type UsoPlantilla = typeof USOS_PLANTILLA[number];
export interface PlantillaMeta {
  nombre: string;
  idioma: string;
  estado: string;
  categoria: string;
  parametros: number | null;
  /** "redes": imagen arriba, dos botones de enlace y «No recibir más» (la plantilla del recordatorio de redes). */
  forma?: "redes";
}

/** Botones de la plantilla de Marketing, en orden. */
export type BotonNuevaPlantilla = { tipo: "url"; texto: string; ejemplo: string } | { tipo: "respuesta"; texto: string };

export interface DatosNuevaPlantilla {
  nombre: string;
  idioma: string;
  texto: string;
  ejemplos: string[];
  /** Plantilla de Marketing con imagen arriba y botones (el recordatorio de redes). */
  marketing?: { imagen: Uint8Array; urlBase: string; botones: BotonNuevaPlantilla[] };
}
interface Cuenta {
  wabaId: string;
  phoneNumberId: string;
  token: string;
}
export interface CatalogoPlantillasMeta {
  listarPlantillas(wabaId: string, token: string, opciones?: { nombre?: string; desde?: string }): Promise<{ plantillas: PlantillaMeta[]; proxima: string | null }>;
  crearPlantilla(wabaId: string, token: string, datos: DatosNuevaPlantilla): Promise<{ estado: string }>;
}
interface RepoPlantillas {
  credencialPlantillas(barberiaId: string): Promise<Cuenta>;
  asignarPlantillas(barberiaId: string, cuenta: Cuenta, plantillas: ConfigMensajeria["plantillas"]): Promise<void>;
  limitarCreacionPlantilla(barberiaId: string, cuenta: Cuenta): Promise<void>;
}

/** Cuerpo del recordatorio mensual: {{1}} el nombre del cliente (o «de nuevo»), {{2}} la barbería. */
export const TEXTO_RECORDATORIO_REDES =
  "¡Hola {{1}}! ¿Qué tal? No te olvides de seguir a {{2}} en redes: ahí subimos los cortes nuevos y las promos del mes. ¡Te esperamos!";

/** Parte fija de los enlaces de los botones: la web pública con barra final; Meta agrega el final por cliente. */
export function baseEnlaces(urlFrontend: string): string {
  return `${urlFrontend.replace(/\/+$/, "")}/`;
}

const formatos: Record<UsoPlantilla, { texto: string; ejemplos: string[] }> = {
  confirmacion: { texto: "Hola, {{1}}. Confirma por este chat tu cita de {{2}} del {{3}} a las {{4}}.", ejemplos: ["Cliente de prueba", "Corte con Alex", "sábado 12 de marzo", "15:30"] },
  recordatorio: { texto: "Hola, {{1}}. Te recordamos tu cita de {{2}} del {{3}} a las {{4}}.", ejemplos: ["Cliente de prueba", "Corte con Alex", "sábado 12 de marzo", "15:30"] },
  cancelacion: { texto: "Hola, {{1}}. Se canceló tu cita de {{2}} del {{3}} a las {{4}}. Escríbenos si necesitas ayuda.", ejemplos: ["Cliente de prueba", "Corte con Alex", "sábado 12 de marzo", "15:30"] },
  // Un solo formato para todo lo que el bot le avisa al equipo: citas, consultas de clientes, quejas, pedidos de persona.
  equipo: { texto: "Aviso del asistente de WhatsApp: {{1}}. Cliente: {{2}}. Detalle: {{3}}. Qué hacer: {{4}}. Gracias.",
    ejemplos: ["Consulta #12 de un cliente", "Juan (+591 7•• ••• 42)", "hacen depilación con hilo?", "Responde a este mensaje y se lo envío al cliente"] },
  cierreCaja: { texto: "Cierre de caja de {{1}}. Fecha: {{2}}. Esperado: {{3}}. Contado: {{4}}. Diferencia: {{5}}. Consulta el panel para ver detalles.", ejemplos: ["Salón de prueba", "12 de marzo", "Bs 40", "Bs 40", "Bs 0"] },
  sellos: { texto: "Hola, {{1}}. Se actualizó tu tarjeta de {{2}}. Sellos: {{3}}. Detalle: {{4}}. Puedes consultar tu tarjeta.", ejemplos: ["Cliente de prueba", "Salón de prueba", "2/5", "Se registró un sello"] },
  redes: { texto: TEXTO_RECORDATORIO_REDES, ejemplos: ["Juan", "Filo Barber Club"] },
};

/** Botones de la plantilla de redes; el orden importa, el envío pone el final de cada enlace por posición. */
export const BOTONES_REDES: BotonNuevaPlantilla[] = [
  { tipo: "url", texto: "Ver nuestras redes", ejemplo: "filo-barber/redes" },
  { tipo: "url", texto: "Reservar cita", ejemplo: "filo-barber" },
  { tipo: "respuesta", texto: "No recibir más" },
];

export class PlantillasWhatsapp {
  constructor(
    private readonly meta: CatalogoPlantillasMeta,
    private readonly repo: RepoPlantillas,
    /** Para la plantilla de redes: su imagen de ejemplo y la web a la que llevan los botones. */
    private readonly redes?: { tarjeta: RenderizadorTarjetaRedes; urlFrontend: string },
  ) {}

  async listar(barberiaId: string, desde?: string) {
    const cuenta = await this.repo.credencialPlantillas(barberiaId);
    return this.meta.listarPlantillas(cuenta.wabaId, cuenta.token, { desde });
  }

  async crear(barberiaId: string, datos: { uso: UsoPlantilla; nombre: string; idioma: string }) {
    const cuenta = await this.repo.credencialPlantillas(barberiaId);
    await this.repo.limitarCreacionPlantilla(barberiaId, cuenta);
    const { texto, ejemplos } = formatos[datos.uso];
    const { uso, ...resto } = datos;
    if (uso !== "redes") return this.meta.crearPlantilla(cuenta.wabaId, cuenta.token, { ...resto, texto, ejemplos });
    if (!this.redes) throw new ErrorReglaNegocio("La plantilla de redes no está disponible en este servidor.");
    const imagen = await this.redes.tarjeta.renderizarRedes({ nombreBarberia: ejemplos[1]!, colorPrimario: null, redes: ["instagram", "tiktok", "facebook"] });
    return this.meta.crearPlantilla(cuenta.wabaId, cuenta.token, {
      ...resto, texto, ejemplos, marketing: { imagen, urlBase: baseEnlaces(this.redes.urlFrontend), botones: BOTONES_REDES },
    });
  }

  async asociar(barberiaId: string, plantillas: ConfigMensajeria["plantillas"]) {
    const cuenta = await this.repo.credencialPlantillas(barberiaId);
    const elegidas = USOS_PLANTILLA.filter((uso) => !!plantillas[uso]);
    const nombres = [...new Set(elegidas.map((uso) => plantillas[uso]!))];
    const disponibles = await Promise.all(nombres.map(async (nombre) => {
      const r = await this.meta.listarPlantillas(cuenta.wabaId, cuenta.token, { nombre });
      return r.plantillas.find((p) => p.nombre === nombre && p.idioma === plantillas.idioma && p.estado === "APPROVED");
    }));
    for (const uso of elegidas) {
      const asociada = disponibles[nombres.indexOf(plantillas[uso]!)];
      const categoria = uso === "redes" ? "MARKETING" : "UTILITY";
      if (asociada?.categoria !== categoria || asociada.parametros !== formatos[uso].ejemplos.length || (uso === "redes") !== (asociada.forma === "redes")) {
        throw new ErrorReglaNegocio("Usa una plantilla aprobada de utilidad, del idioma elegido y compatible con el aviso.");
      }
    }
    await this.repo.asignarPlantillas(barberiaId, cuenta, plantillas);
  }
}
