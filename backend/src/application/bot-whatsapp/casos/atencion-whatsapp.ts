import { ErrorNoEncontrado, ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import { normalizarChat } from "../mensajes/lenguaje-conversacion.js";
import { dentroDeVentana } from "../mensajes/ventana-conversacion.js";
import type { BandejaWhatsappRepo, ClaveAtencion, EventoEntrega, EventoHumano, HiloWhatsapp, MinutosPausa } from "../puertos/atencion-whatsapp.js";
import type { CanalWhatsapp } from "../puertos/canal-whatsapp.js";
import type { AjustesWhatsapp } from "../puertos/conexiones-whatsapp.js";
import type { BarberiaMensajeria, DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";

function pausada(hilo: HiloWhatsapp, ahora: Date) {
  return hilo.humana || !!hilo.pausaHasta && hilo.pausaHasta > ahora;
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
    private readonly registro: RegistroMensajes, private readonly canal: CanalWhatsapp, private readonly reloj: Reloj) {}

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
