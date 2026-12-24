import { pedirAdmin } from "./cliente";

export type DiaFicha = "lunes" | "martes" | "miercoles" | "jueves" | "viernes" | "sabado" | "domingo";
export interface TramoFicha { abre: string; cierra: string }
export interface FichaBot {
  horario: Record<DiaFicha, TramoFicha | null> | null;
  feriados: { fecha: string; nombre: string }[];
  pagos: { efectivo: boolean; qr: boolean; tarjeta: boolean; transferencia: boolean } | null;
  adelanto: { pide: boolean; montoCentavos: number | null } | null;
  factura: boolean | null;
  toleranciaMin: number | null;
  sinCita: boolean | null;
  domicilio: boolean | null;
  parqueo: string | null;
  redes: { instagram: string | null; facebook: string | null; tiktok: string | null };
  /** Tras confirmar una cita, el bot invita al cliente a seguir las redes (una vez cada 30 días). */
  invitarRedes: boolean;
  /** El día 1 de cada mes, a los clientes que no reservaron el mes anterior (plantilla de Marketing, Meta la cobra). */
  recordatorioRedes: boolean;
  promociones: { titulo: string; detalle: string; hasta: string | null }[];
  preguntas: { pregunta: string; frases: string[]; respuesta: string }[];
}
export interface ResumenRecordatorioRedes {
  activo: boolean;
  plantillaLista: boolean;
  conRedes: boolean;
  destinatarios: number;
  bajas: number;
  proximoEnvio: string;
}

export interface FichaRespuesta {
  barberiaId: string;
  nombre: string;
  direccion: string | null;
  ubicacion: boolean;
  ficha: FichaBot;
  faltantes: { obligatorios: string[]; opcionales: string[] };
}

export interface BotonSalida { id: string; titulo: string }
export type MensajeVista =
  | { tipo: "texto"; texto: string }
  | { tipo: "botones"; cuerpo: string; botones: BotonSalida[]; pie?: string; imagenUrl?: string }
  | { tipo: "enlace"; cuerpo: string; textoBoton: string; url: string; pie?: string; imagenUrl?: string }
  | { tipo: "lista"; cuerpo: string; textoBoton: string; secciones: { titulo: string; filas: { id: string; titulo: string; descripcion?: string }[] }[]; pie?: string }
  | { tipo: "plantilla"; nombre: string };

export interface VarianteGuionVista {
  id: string;
  nombre: string;
  cuando: string;
  texto: string;
  botones: { id: string; titulo: string; funcion?: string }[];
  enlace?: { tipo: string; titulo: string };
  foto?: string;
  pie?: string;
  accion?: string;
  original: { texto: string; botones: string[]; enlace: string | null; pie: string | null };
  editada: boolean;
}
export interface SituacionGuionVista {
  id: string;
  familia: string;
  titulo: string;
  motor: boolean;
  soloBoton: boolean;
  equipo: boolean;
  activa: boolean;
  frases: string[];
  frasesExtra: string[];
  variables: string[];
  variantes: VarianteGuionVista[];
}
export interface AjusteVariante { texto?: string; botones?: string[]; enlace?: string; pie?: string; foto?: boolean }
export interface ContenidoGuion {
  situaciones: Record<string, { activa?: boolean; frasesExtra?: string[]; variantes?: Record<string, AjusteVariante> }>;
}
export interface ResumenVersion { version: number; nota: string | null; publicadaEn: string | null; actualizadoEn: string; cambios: number }
export interface GuionVista {
  borrador: ResumenVersion | null;
  publicada: ResumenVersion | null;
  contenido: ContenidoGuion;
  familias: Record<string, string>;
  variables: Record<string, string>;
  situaciones: SituacionGuionVista[];
}
export interface VistaPrevia { situacion: string; variante: string; mensaje: MensajeVista | null; vacias: string[]; accion?: string }
export interface FallaPrueba { situacion: string; barberia: string; frase?: string; problema: string }
export interface ResultadoPruebas { casos: number; errores: FallaPrueba[]; avisos: FallaPrueba[] }
export interface GrupoNoEntendido { normalizado: string; ejemplo: string; cantidad: number; barberias: number; ultimo: string }
export interface EstadoFicha { barberiaId: string; nombre: string; faltantes: string[]; opcionales: number; lista: boolean }

export const guionApi = {
  obtener: () => pedirAdmin<GuionVista>("/guion-bot"),
  guardar: (contenido: ContenidoGuion) => pedirAdmin<ResumenVersion>("/guion-bot/borrador", { metodo: "PUT", cuerpo: { contenido } }),
  descartar: () => pedirAdmin<void>("/guion-bot/borrador", { metodo: "DELETE" }),
  publicar: (nota: string | null) => pedirAdmin<ResumenVersion>("/guion-bot/publicar", { metodo: "POST", cuerpo: { nota } }),
  versiones: () => pedirAdmin<{ versiones: ResumenVersion[] }>("/guion-bot/versiones"),
  restaurar: (version: number) => pedirAdmin<ResumenVersion>(`/guion-bot/versiones/${version}/restaurar`, { metodo: "POST" }),
  previsualizar: (e: { situacion: string; variante?: string; barberiaId?: string | null; contenido?: ContenidoGuion }) =>
    pedirAdmin<VistaPrevia>("/guion-bot/previsualizar", { metodo: "POST", cuerpo: e }),
  probar: (contenido?: ContenidoGuion) => pedirAdmin<ResultadoPruebas>("/guion-bot/probar", { metodo: "POST", cuerpo: contenido ? { contenido } : {} }),
  noEntendidas: () => pedirAdmin<{ grupos: GrupoNoEntendido[] }>("/guion-bot/no-entendidas"),
  asignar: (normalizado: string, situacion: string, frase: string) =>
    pedirAdmin<{ marcadas: number }>("/guion-bot/no-entendidas/asignar", { metodo: "POST", cuerpo: { normalizado, situacion, frase } }),
  ignorar: (normalizado: string) => pedirAdmin<{ marcadas: number }>("/guion-bot/no-entendidas/ignorar", { metodo: "POST", cuerpo: { normalizado } }),
  fichas: () => pedirAdmin<{ barberias: EstadoFicha[] }>("/guion-bot/fichas"),
  ficha: (barberiaId: string) => pedirAdmin<FichaRespuesta>(`/barberias/${barberiaId}/ficha-bot`),
  recordatorioRedes: (barberiaId: string) => pedirAdmin<ResumenRecordatorioRedes>(`/barberias/${barberiaId}/ficha-bot/recordatorio-redes`),
  guardarFicha: (barberiaId: string, ficha: FichaBot) =>
    pedirAdmin<FichaRespuesta>(`/barberias/${barberiaId}/ficha-bot`, { metodo: "PUT", cuerpo: ficha }),
};
