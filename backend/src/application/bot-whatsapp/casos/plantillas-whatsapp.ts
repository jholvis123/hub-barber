import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { ConfigMensajeria } from "../puertos/config-mensajeria.js";

export const USOS_PLANTILLA = ["confirmacion", "recordatorio", "cancelacion", "equipo", "cierreCaja", "sellos"] as const;
export type UsoPlantilla = typeof USOS_PLANTILLA[number];
export interface PlantillaMeta {
  nombre: string;
  idioma: string;
  estado: string;
  categoria: string;
  parametros: number | null;
}
interface Cuenta {
  wabaId: string;
  phoneNumberId: string;
  token: string;
}
export interface CatalogoPlantillasMeta {
  listarPlantillas(wabaId: string, token: string, opciones?: { nombre?: string; desde?: string }): Promise<{ plantillas: PlantillaMeta[]; proxima: string | null }>;
  crearPlantilla(wabaId: string, token: string, datos: { nombre: string; idioma: string; texto: string; ejemplos: string[] }): Promise<{ estado: string }>;
}
interface RepoPlantillas {
  credencialPlantillas(barberiaId: string): Promise<Cuenta>;
  asignarPlantillas(barberiaId: string, cuenta: Cuenta, plantillas: ConfigMensajeria["plantillas"]): Promise<void>;
  limitarCreacionPlantilla(barberiaId: string, cuenta: Cuenta): Promise<void>;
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
};

export class PlantillasWhatsapp {
  constructor(private readonly meta: CatalogoPlantillasMeta, private readonly repo: RepoPlantillas) {}

  async listar(barberiaId: string, desde?: string) {
    const cuenta = await this.repo.credencialPlantillas(barberiaId);
    return this.meta.listarPlantillas(cuenta.wabaId, cuenta.token, { desde });
  }

  async crear(barberiaId: string, datos: { uso: UsoPlantilla; nombre: string; idioma: string }) {
    const cuenta = await this.repo.credencialPlantillas(barberiaId);
    await this.repo.limitarCreacionPlantilla(barberiaId, cuenta);
    const { texto, ejemplos } = formatos[datos.uso];
    return this.meta.crearPlantilla(cuenta.wabaId, cuenta.token, { ...datos, texto, ejemplos });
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
      if (asociada?.categoria !== "UTILITY" || asociada.parametros !== formatos[uso].ejemplos.length) {
        throw new ErrorReglaNegocio("Usa una plantilla aprobada de utilidad, del idioma elegido y compatible con el aviso.");
      }
    }
    await this.repo.asignarPlantillas(barberiaId, cuenta, plantillas);
  }
}
