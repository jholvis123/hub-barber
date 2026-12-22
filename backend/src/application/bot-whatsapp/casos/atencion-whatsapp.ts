import { ErrorNoEncontrado, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { ColaTareas } from "../../compartido/puertos/cola-tareas.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import { normalizarChat } from "../mensajes/lenguaje-conversacion.js";
import { dentroDeVentana } from "../mensajes/ventana-conversacion.js";
import type { BandejaWhatsappRepo, ClaveAtencion, EventoEntrega, EventoHumano, HiloWhatsapp, MinutosPausa } from "../puertos/atencion-whatsapp.js";
import type { CanalWhatsapp } from "../puertos/canal-whatsapp.js";
import type { AjustesWhatsapp } from "../puertos/conexiones-whatsapp.js";
import type { BarberiaMensajeria, DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";

/**
 * Minutos que el cliente espera a una persona. Si nadie del equipo le escribe, el bot le manda la web para reservar
 * y vuelve a atenderlo; y un saludo tras ese tiempo sin el equipo empieza una conversación nueva.
 */
export const MINUTOS_ESPERA_PERSONA = 5;
export const TAREA_ESPERA_PERSONA = "atencion-espera-persona";

export interface DatosEsperaPersona {
  clave: ClaveAtencion;
  /** Cuándo pidió la persona: si el equipo actuó después, la espera ya no vence. */
  desde: string;
}

/** Programa el fin de la espera y arma el enlace a la web del cliente. */
export interface DependenciasEspera {
  cola: ColaTareas;
  enlace(barberia: BarberiaMensajeria, destinatario: string): Promise<string>;
}

function pausada(hilo: HiloWhatsapp, ahora: Date) {
  return hilo.humana || !!hilo.pausaHasta && hilo.pausaHasta > ahora;
}

const VOLVER_AL_BOT = /^(menu|el menu|ver menu|inicio|asistente|bot|volver)$/;
const SALUDO = /^(hola+|holi+s?|ola+|buenas+|buen(?:os|as)? (?:dias?|tardes|noches)|buen dia|que tal|q tal|hey|holaa+ .*|hola .*|buenas .*|buen(?:os|as)? (?:dias?|tardes|noches) .*)$/;

/** «hola», «buenas tardes», «hola, buen día»…: con el equipo ausente, empieza una conversación nueva. */
export function esSaludo(texto: string) {
  const t = normalizarChat(texto).replace(/[,;:!¡?¿.]+/g, " ").replace(/\s+/g, " ").trim();
  return t.split(" ").length <= 5 && SALUDO.test(t);
}

function modoManual(ajustes?: AjustesWhatsapp) {
  return ajustes?.botHabilitado === false || !!ajustes?.atencionHumana || ajustes?.modalidad === "manual";
}

export function solicitaPersona(texto: string) {
  const mensaje = normalizarChat(texto);
  return !/^(no|nunca)\b/.test(mensaje) &&
    /\b(atencion humana|hablar con (?:una persona|alguien|un humano|el dueno|(?:mi|el) barbero)|(?:pasame|comunicame|transferime|derivame) con (?:el dueno|una persona|(?:mi|el) barbero)|que me atienda (?:una persona|el dueno|mi barbero))\b/.test(mensaje);
}

export class AtencionWhatsapp {
  constructor(private readonly repo: BandejaWhatsappRepo, private readonly directorio: DirectorioBarberias,
    private readonly registro: RegistroMensajes, private readonly canal: CanalWhatsapp, private readonly reloj: Reloj,
    private readonly espera?: DependenciasEspera) {}

  identificar(clave: ClaveAtencion, bsuid?: string) {
    return this.repo.identificar(clave, bsuid);
  }

  /** `derivar = false`: el guion responde primero y después pide a la persona (con `pedir`). */
  async iniciar(clave: ClaveAtencion, barberia: BarberiaMensajeria, texto: string, derivar = true) {
    const ahora = this.reloj.ahora();
    const hilo = await this.repo.tocar(clave, ahora);
    if (derivar && solicitaPersona(texto)) {
      await this.repo.decidir(clave, "pedir", ahora);
      return null;
    }
    return modoManual(barberia.ajustesWhatsapp) || pausada(hilo, ahora) ? null : hilo.revision;
  }

  /**
   * El cliente escribe mientras espera a una persona que él pidió. «menú» lo devuelve al asistente;
   * cualquier otra cosa recibe una sola vez, por espera, el aviso de que el equipo ya sabe.
   */
  async enEspera(clave: ClaveAtencion, barberia: BarberiaMensajeria, texto: string): Promise<"volver" | "avisar" | null> {
    const ahora = this.reloj.ahora();
    const hilo = await this.repo.tocar(clave, ahora);
    if (modoManual(barberia.ajustesWhatsapp) || !hilo.humana) return null;
    const equipoAusente = !hilo.decisionEn || +ahora - +hilo.decisionEn >= MINUTOS_ESPERA_PERSONA * 60_000;
    if (VOLVER_AL_BOT.test(normalizarChat(texto)) || (equipoAusente && esSaludo(texto))) {
      await this.repo.decidir(clave, "reanudar", ahora);
      return "volver";
    }
    return hilo.solicitada && await this.repo.anotarEspera(clave, ahora) ? "avisar" : null;
  }

  /** El cliente pidió hablar con alguien: el bot calla y, si nadie le escribe en MINUTOS_ESPERA_PERSONA, le manda la web. */
  async pedirPersona(clave: ClaveAtencion) {
    const ahora = this.reloj.ahora();
    await this.repo.decidir(clave, "pedir", ahora);
    await this.espera?.cola.encolar(TAREA_ESPERA_PERSONA, { clave: { barberiaId: clave.barberiaId, phoneNumberId: clave.phoneNumberId,
      destinatario: clave.destinatario }, desde: ahora.toISOString() } satisfies DatosEsperaPersona,
    { ejecutarEn: new Date(+ahora + MINUTOS_ESPERA_PERSONA * 60_000), claveUnica: `${clave.barberiaId}:${clave.destinatario}:${+ahora}` });
  }

  /** Nadie del equipo le escribió a tiempo: el bot vuelve y le ofrece reservar en la web. */
  async vencerEspera({ clave, desde }: DatosEsperaPersona): Promise<boolean> {
    const pedido = new Date(desde);
    const hilo = await this.repo.conHilo(clave, async (h) => h);
    // El equipo respondió, tomó o reanudó la conversación después del pedido: no hay nada que vencer.
    if (!hilo?.humana || !hilo.solicitada || (hilo.decisionEn && +hilo.decisionEn > +pedido + 1000)) return false;
    const barberia = await this.directorio.porId(clave.barberiaId);
    if (!barberia || barberia.phoneNumberId !== clave.phoneNumberId || modoManual(barberia.ajustesWhatsapp) || !this.espera) return false;
    await this.repo.decidir(clave, "reanudar", this.reloj.ahora());
    const url = await this.espera.enlace(barberia, clave.destinatario);
    await this.canal.enviar(clave.phoneNumberId, clave.destinatario, { tipo: "enlace", textoBoton: "Reservar en la web", url,
      cuerpo: `El equipo de *${barberia.nombre}* está ocupado en este momento. Para no hacerte esperar, puedes reservar tu cita directo en la web: eliges servicio, barbero y hora en un minuto.\n\nY si necesitas algo más, escríbeme por aquí.` },
    clave.barberiaId);
    return true;
  }

  /** El cliente pidió una persona (o se quejó): el bot calla y la conversación queda en la bandeja. */
  async pedir(clave: ClaveAtencion) {
    await this.repo.decidir(clave, "pedir", this.reloj.ahora());
  }

  /** El cliente pidió algo al equipo (un dato, un objeto olvidado): queda en la bandeja y el bot sigue atendiendo. */
  async avisar(clave: ClaveAtencion) {
    await this.repo.avisar(clave, this.reloj.ahora());
  }

  async automatico(clave: ClaveAtencion, revision: number, cuenta: string | undefined, enviar: () => Promise<boolean>) {
    return (await this.repo.conHilo(clave, async (hilo) => {
      if (hilo.revision !== revision || pausada(hilo, this.reloj.ahora())) return false;
      const actual = await this.directorio.porPhoneNumberId(clave.phoneNumberId);
      return actual?.id === clave.barberiaId && actual.messagingAccountId === cuenta && !modoManual(actual.ajustesWhatsapp) ? enviar() : false;
    })) ?? false;
  }

  async eco(evento: EventoHumano) {
    const barberia = await this.directorio.porPhoneNumberId(evento.phoneNumberId);
    if (!barberia?.coexistencia || barberia.messagingAccountId !== evento.cuenta) return;
    const ajustes = barberia.ajustesWhatsapp;
    const clave = { barberiaId: barberia.id, phoneNumberId: evento.phoneNumberId, destinatario: evento.cliente };
    const destinatario = await this.repo.identificar(clave, evento.bsuid);
    const pausa = ajustes?.pausaMinutos === undefined ? 30 : ajustes.pausaMinutos;
    await this.repo.eco({ ...clave, destinatario }, evento, ajustes?.modalidad === "mixta" ? pausa : undefined);
  }

  async entrega(evento: EventoEntrega) {
    const barberia = await this.directorio.porPhoneNumberId(evento.phoneNumberId);
    if (!barberia || barberia.messagingAccountId && barberia.messagingAccountId !== evento.cuenta) return;
    await this.repo.entrega({ barberiaId: barberia.id, phoneNumberId: evento.phoneNumberId }, evento);
  }

  async listar(barberiaId: string, despues?: string) {
    const barberia = await this.directorio.porId(barberiaId);
    if (!barberia?.phoneNumberId) return { disponible: false, puedeReactivar: false, hilos: [], siguiente: null };
    const ambito = { barberiaId, phoneNumberId: barberia.phoneNumberId };
    const { hilos, siguiente } = await this.repo.listar(ambito, despues);
    return { disponible: true, puedeReactivar: !modoManual(barberia.ajustesWhatsapp),
      hilos: hilos.map((h) => this.resumen(h, barberia.ajustesWhatsapp)), siguiente };
  }

  async pendientes(barberiaId: string) {
    const barberia = await this.directorio.porId(barberiaId);
    const cantidad = barberia?.phoneNumberId ? await this.repo.pendientes({ barberiaId, phoneNumberId: barberia.phoneNumberId }) : 0;
    return { cantidad };
  }

  async leer(barberiaId: string, id: string, antes?: string) {
    const { hilo, barberia } = await this.buscar(barberiaId, id);
    const ultimo = await this.registro.ultimoEntrante(barberiaId, hilo.destinatario, hilo.phoneNumberId);
    return { hilo: this.resumen(hilo, barberia.ajustesWhatsapp),
      ventana: dentroDeVentana(ultimo, this.reloj.ahora()), ...await this.repo.historial(hilo, antes) };
  }

  async decidir(barberiaId: string, id: string, accion: "pausar" | "reanudar", minutos?: MinutosPausa) {
    const { hilo } = await this.buscar(barberiaId, id);
    await this.repo.decidir(hilo, accion, this.reloj.ahora(), minutos);
  }

  async responder(barberiaId: string, id: string, operacion: string, texto: string) {
    const { hilo } = await this.buscar(barberiaId, id);
    const ultimo = await this.registro.ultimoEntrante(barberiaId, hilo.destinatario, hilo.phoneNumberId);
    if (!dentroDeVentana(ultimo, this.reloj.ahora())) throw new ErrorReglaNegocio("Ya terminó la ventana de atención de WhatsApp.");
    await this.repo.enviarManual(hilo, operacion, texto, async () => {
      const actual = await this.directorio.porPhoneNumberId(hilo.phoneNumberId);
      const ultimo = await this.registro.ultimoEntrante(barberiaId, hilo.destinatario, hilo.phoneNumberId);
      if (actual?.id !== barberiaId || !dentroDeVentana(ultimo, this.reloj.ahora())) {
        throw new ErrorReglaNegocio("El número no está disponible o ya terminó la ventana de atención de WhatsApp.");
      }
      return this.canal.enviar(hilo.phoneNumberId, hilo.destinatario, { tipo: "texto", texto }, barberiaId);
    });
  }

  private resumen(hilo: HiloWhatsapp, ajustes?: AjustesWhatsapp) {
    return { id: hilo.id, cliente: hilo.nombre || (hilo.destinatario.startsWith("+") ? hilo.destinatario : "Usuario de WhatsApp"),
      actividadEn: hilo.actividadEn, solicitada: hilo.solicitada, pausaHasta: hilo.pausaHasta,
      humana: hilo.humana, pausada: modoManual(ajustes) || pausada(hilo, this.reloj.ahora()) };
  }

  private async conexion(barberiaId: string) {
    const barberia = await this.directorio.porId(barberiaId);
    if (!barberia?.phoneNumberId) throw new ErrorReglaNegocio("Conecta un número vigente para abrir su bandeja.");
    return { barberia, ambito: { barberiaId, phoneNumberId: barberia.phoneNumberId } };
  }

  private async buscar(barberiaId: string, id: string) {
    const { barberia, ambito } = await this.conexion(barberiaId);
    const hilo = await this.repo.porId(ambito, id);
    if (!hilo) throw new ErrorNoEncontrado("Conversación no encontrada.");
    return { barberia, hilo };
  }
}
