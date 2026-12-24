import { ESTADOS_ABIERTOS, idBotonAdelanto, leerBotonAdelanto, type CuentaCobro } from "../../../domain/adelantos/adelanto.js";
import { Dinero } from "../../../domain/compartido/dinero.js";
import { etiquetaHora, minutoLocal } from "../../../domain/compartido/zona-horaria.js";
import type { CobrarAdelanto, NotificadorAdelantos } from "../../adelantos/casos/cobrar-adelanto.js";
import type { PagoAdelantoDetalle, RepositorioAdelantos } from "../../adelantos/puertos/repositorio-adelantos.js";
import type { OptimizadorImagenes } from "../../barberos/puertos/optimizador-imagenes.js";
import type { AlmacenArchivos } from "../../compartido/puertos/almacen-archivos.js";
import type { GeneradorId } from "../../compartido/puertos/generador-id.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import { fechaParaMensaje } from "../mensajes/aviso-reserva.js";
import type { MensajeEntrante } from "../mensajes/mensaje-entrante.js";
import type { MensajeSaliente } from "../mensajes/mensaje-saliente.js";
import { enviarDentroDeVentana } from "../mensajes/ventana-conversacion.js";
import type { CanalWhatsapp } from "../puertos/canal-whatsapp.js";
import { numeroParaVentana, type BarberiaMensajeria, type DirectorioBarberias } from "../puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../puertos/registro-mensajes.js";
import type { AvisosGuion } from "./avisos-guion.js";
import type { EnviadorMensajes } from "./enviador-mensajes.js";

export interface DependenciasAdelantosChat {
  cobro: Pick<CobrarAdelanto, "abiertoDelCliente" | "recibirComprobante" | "revisar">;
  adelantos: Pick<RepositorioAdelantos, "cuenta" | "deReserva" | "listar" | "pago">;
  directorio: Pick<DirectorioBarberias, "porId" | "telefonoDueno">;
  avisos: Pick<AvisosGuion, "aEquipo">;
  enviador: EnviadorMensajes;
  registro: Pick<RegistroMensajes, "ultimoEntrante">;
  fotos: { canal: Pick<CanalWhatsapp, "descargar">; archivos: AlmacenArchivos; optimizador: OptimizadorImagenes };
  ids: GeneradorId;
  reloj: Reloj;
  /** El admin avisa a sus barberos de la cita ya pagada. */
  citaPagada?: (barberiaId: string, reservaId: string) => Promise<void>;
}

/** «ver pagos», «pagos pendientes», «comprobantes». */
export const PEDIR_PAGOS_PENDIENTES = /^(?:ver )?(?:los )?(?:pagos|comprobantes|adelantos)(?: pendientes| por (?:verificar|revisar))?$/;
const MAX_PENDIENTES = 5;

const dinero = (centavos: number, moneda: string) => Dinero.deCentavos(centavos, moneda).formatear();
const cuandoCita = (inicio: Date, zona: string) => `${fechaParaMensaje(inicio, zona)} a las ${etiquetaHora(minutoLocal(inicio, zona))}`;
const horaLimite = (venceEn: Date, zona: string) => etiquetaHora(minutoLocal(venceEn, zona));

/** El adelanto con QR en el chat: el QR al cliente, su comprobante al admin y lo que el admin decide, de vuelta al cliente. */

/** Respuesta al comprobante: sin montos ni porcentajes, solo que se recibió y que lo revisa un administrador. */
export const COMPROBANTE_RECIBIDO = "📩 ¡Gracias por tu reserva! Hemos recibido tu comprobante. Lo estoy enviando a un administrador para que lo revise y confirme tu cita.";
export class AdelantosChat implements NotificadorAdelantos {
  constructor(private readonly d: DependenciasAdelantosChat) {}

  /** El QR con el monto y el plazo, para una cita recién apartada o cuando el cliente intenta confirmarla. null si no hay adelanto abierto. */
  async cobroDeReserva(barberia: BarberiaMensajeria, reservaId: string): Promise<MensajeSaliente | null> {
    const pago = await this.d.adelantos.deReserva(barberia.id, reservaId);
    if (!pago || !ESTADOS_ABIERTOS.includes(pago.estado)) return null;
    const detalle = await this.d.adelantos.pago(barberia.id, pago.id);
    return detalle ? this.cobro(barberia, detalle) : null;
  }

  private async cobro(barberia: BarberiaMensajeria, pago: PagoAdelantoDetalle, intro = ""): Promise<MensajeSaliente> {
    const cuenta = await this.d.adelantos.cuenta(barberia.id);
    const r = pago.reserva;
    const monto = dinero(pago.montoCentavos, pago.moneda);
    const cuerpo = pago.estado === "en_revision"
      ? COMPROBANTE_RECIBIDO
      : `${intro}💳 *Para confirmar tu cita* (${r.servicio} con ${r.barbero}, ${cuandoCita(r.inicio, barberia.zonaHoraria)}) `
        + `adelanta *${monto}* (${cuenta.ajustes.porcentaje} % de ${dinero(r.precioCentavos, pago.moneda)}) con este QR.\n\n`
        + `Luego envíame aquí la *foto del comprobante*. Te aparto el horario hasta las *${horaLimite(pago.venceEn, barberia.zonaHoraria)}*.\n\n`
        + `_Si cancelas con más de 24 h de anticipación, la barbería revisa la devolución del adelanto; con menos de 24 h no se devuelve._`;
    if (pago.estado === "en_revision" || !cuenta.qr) return { tipo: "texto", texto: cuerpo };
    return { tipo: "imagen", imagen: { clave: cuenta.qr.clave, fondo: "#ffffff" }, cuerpo };
  }

  /** El cliente mandó una foto con un adelanto abierto: es su comprobante. null si no tiene adelanto abierto. */
  async recibirFoto(barberia: BarberiaMensajeria, mensaje: MensajeEntrante): Promise<MensajeSaliente | null> {
    if (mensaje.noTexto !== "imagen") return null;
    const pago = await this.d.cobro.abiertoDelCliente(barberia.id, mensaje.telefono);
    if (!pago) return null;
    const fallo: MensajeSaliente = { tipo: "texto",
      texto: "No pude abrir la foto del comprobante. ¿Me la envías otra vez? Que se vea el monto y el número de operación." };
    if (!mensaje.mediaId || !barberia.phoneNumberId || !this.d.fotos.canal.descargar) return fallo;
    const foto = await this.d.fotos.canal.descargar(barberia.phoneNumberId, mensaje.mediaId, barberia.id).catch(() => null);
    if (!foto) return fallo;
    const imagen = await this.d.fotos.optimizador.optimizar(foto.datos, { anchoMax: 1200, altoMax: 2000 });
    // El id al azar evita que la dirección del comprobante se pueda adivinar.
    const clave = `barberias/${barberia.id}/comprobantes/${pago.id}-${this.d.ids.nuevo()}.${imagen.extension}`;
    await this.d.fotos.archivos.guardar(clave, imagen.datos);
    const actualizado = await this.d.cobro.recibirComprobante(barberia.id, pago.id, clave);
    if (!actualizado) return { tipo: "texto", texto: "Ese adelanto ya quedó resuelto. Escribe «mis citas» para ver cómo está tu cita." };
    return { tipo: "texto", texto: pago.estado === "en_revision"
      ? "📩 Recibí la nueva foto. Se la paso al equipo con la anterior para que lo revise."
      : COMPROBANTE_RECIBIDO };
  }

  /** El dueño tocó «Pago recibido» o «No llegó» en el comprobante. null si no es un botón de adelanto. */
  async accionDueno(barberia: BarberiaMensajeria, mensaje: MensajeEntrante): Promise<MensajeSaliente | null> {
    const boton = leerBotonAdelanto(mensaje.botonId);
    if (!boton) return null;
    if (await this.d.directorio.telefonoDueno(barberia.id) !== mensaje.telefono) {
      return { tipo: "texto", texto: "Solo el número del dueño puede verificar los adelantos. También se revisan en el panel, en «Pagos por verificar»." };
    }
    const r = await this.d.cobro.revisar(barberia.id, boton.pagoId, boton.aprobado, null);
    if (r.resultado === "no-encontrado") return { tipo: "texto", texto: "No encontré ese adelanto." };
    const p = r.pago;
    const quien = `${p.reserva.cliente ?? p.reserva.telefono} · ${cuandoCita(p.reserva.inicio, barberia.zonaHoraria)}`;
    if (r.resultado === "ya-resuelto") return { tipo: "texto", texto: `Ese adelanto ya estaba resuelto (${p.estado.replace("_", " ")}). ${quien}` };
    if (r.resultado === "cita-no-vigente") return { tipo: "texto", texto: `Esa cita ya no está pendiente (se canceló o ya pasó). No cambié nada. ${quien}` };
    if (r.resultado === "rechazado") {
      return { tipo: "texto", texto: `Listo, le pedí al cliente otra foto del comprobante. Tiene hasta las ${horaLimite(p.venceEn, barberia.zonaHoraria)}; si no, se libera el horario.\n${quien}` };
    }
    return { tipo: "texto", texto: `✅ Adelanto de ${dinero(p.montoCentavos, p.moneda)} verificado. ${"confirmada" in r && r.confirmada ? "La cita quedó confirmada y le avisé al cliente." : "Ya no se pudo confirmar la cita (pasó su hora)."}\n${quien}` };
  }

  /** «ver pagos»: los comprobantes que esperan revisión, cada uno con sus botones. */
  async pendientes(barberia: BarberiaMensajeria, telefono: string): Promise<MensajeSaliente[]> {
    if (await this.d.directorio.telefonoDueno(barberia.id) !== telefono) {
      return [{ tipo: "texto", texto: "Los adelantos los verifica el dueño. Puedes verlos en el panel, en «Pagos por verificar»." }];
    }
    const pagos = await this.d.adelantos.listar(barberia.id, ["en_revision"], MAX_PENDIENTES + 1);
    if (!pagos.length) return [{ tipo: "texto", texto: "No hay comprobantes por verificar. 👌" }];
    return [
      ...pagos.slice(0, MAX_PENDIENTES).map((p) => this.tarjetaRevision(barberia, p)),
      ...(pagos.length > MAX_PENDIENTES ? [{ tipo: "texto" as const, texto: "Hay más comprobantes por verificar en el panel, en «Pagos por verificar»." }] : []),
    ];
  }

  private tarjetaRevision(barberia: BarberiaMensajeria, p: PagoAdelantoDetalle): MensajeSaliente {
    const r = p.reserva;
    const cuerpo = `💳 *Comprobante de adelanto*\n\n👤 ${r.cliente ?? "Cliente"} · ${r.telefono}\n✂️ ${r.servicio} con ${r.barbero}\n📅 ${cuandoCita(r.inicio, barberia.zonaHoraria)}\n`
      + `💰 Adelanto esperado: *${dinero(p.montoCentavos, p.moneda)}*\n\nRevisa en tu app del banco que el dinero llegó antes de tocar «Pago recibido». Un comprobante se puede falsificar.`;
    return {
      tipo: "botones", cuerpo,
      ...(p.comprobanteClave && { imagen: { clave: p.comprobanteClave, fondo: "#ffffff" } }),
      botones: [{ id: idBotonAdelanto.recibido(p.id), titulo: "✅ Pago recibido" }, { id: idBotonAdelanto.noLlego(p.id), titulo: "❌ No llegó" }],
    };
  }

  // ─── Avisos (NotificadorAdelantos) ───

  async comprobante(pago: PagoAdelantoDetalle): Promise<void> {
    const barberia = await this.d.directorio.porId(pago.barberiaId);
    const dueno = barberia && await this.d.directorio.telefonoDueno(barberia.id);
    if (!barberia || !dueno) return;
    await this.d.avisos.aEquipo(barberia, dueno, this.tarjetaRevision(barberia, pago), ["Comprobante de adelanto", pago.reserva.cliente ?? pago.reserva.telefono,
      cuandoCita(pago.reserva.inicio, barberia.zonaHoraria),
      `Adelanto de ${dinero(pago.montoCentavos, pago.moneda)}. Responde «ver pagos» para revisarlo.`]);
  }

  async aprobado(pago: PagoAdelantoDetalle): Promise<void> {
    const barberia = await this.d.directorio.porId(pago.barberiaId);
    if (!barberia) return;
    const r = pago.reserva;
    const resta = Math.max(r.precioCentavos - pago.montoCentavos, 0);
    await this.alCliente(barberia, r.telefono, { tipo: "texto", texto: `✅ *¡Recibimos tu adelanto de ${dinero(pago.montoCentavos, pago.moneda)}!* Tu cita quedó confirmada.\n\n`
      + `✂️ ${r.servicio} con ${r.barbero}\n📅 ${cuandoCita(r.inicio, barberia.zonaHoraria)}\n`
      + (resta > 0 ? `💵 En la barbería pagas el resto: *${dinero(resta, pago.moneda)}*.\n` : "") + "\n¡Te esperamos!" });
    await this.d.citaPagada?.(barberia.id, pago.reservaId);
  }

  async rechazado(pago: PagoAdelantoDetalle): Promise<void> {
    const barberia = await this.d.directorio.porId(pago.barberiaId);
    if (!barberia) return;
    await this.alCliente(barberia, pago.reserva.telefono,
      await this.cobro(barberia, pago, `❌ *${barberia.nombre}* no encontró tu adelanto en su cuenta. Revisa el pago y envíame otra foto del comprobante.\n\n`));
  }

  async vencido(pago: PagoAdelantoDetalle): Promise<void> {
    const barberia = await this.d.directorio.porId(pago.barberiaId);
    if (!barberia) return;
    await this.alCliente(barberia, pago.reserva.telefono, { tipo: "texto", texto: `⌛ No recibí el comprobante del adelanto a tiempo, así que liberé tu horario del ${cuandoCita(pago.reserva.inicio, barberia.zonaHoraria)}.\n\n`
      + "Si aún quieres la cita, escríbeme y te ayudo a reservar de nuevo." });
  }

  async qrPorVencer(cuenta: CuentaCobro): Promise<void> {
    const barberia = await this.d.directorio.porId(cuenta.barberiaId);
    const dueno = barberia && await this.d.directorio.telefonoDueno(barberia.id);
    if (!barberia || !dueno || !cuenta.qr) return;
    const vence = fechaParaMensaje(cuenta.qr.venceEn, barberia.zonaHoraria);
    await this.d.avisos.aEquipo(barberia, dueno, { tipo: "texto", texto: `⚠️ El QR de cobro de *${barberia.nombre}* vence el ${vence}.\n\n`
      + "Sube el QR nuevo de tu banco en el panel (Barbería → Adelanto con QR). Si vence, las citas se confirman sin adelanto." },
    ["QR de cobro por vencer", barberia.nombre, vence, "Sube el QR nuevo en el panel para seguir pidiendo adelantos."]);
  }

  /** Al cliente solo dentro de la ventana de 24 h: acaba de escribir (mandó la foto) o de reservar. */
  private async alCliente(barberia: BarberiaMensajeria, telefono: string, mensaje: MensajeSaliente): Promise<void> {
    const ultimo = await this.d.registro.ultimoEntrante(barberia.id, telefono, numeroParaVentana(barberia));
    await enviarDentroDeVentana(ultimo, this.d.reloj.ahora(), () => this.d.enviador.enviar(barberia, telefono, mensaje));
  }
}
