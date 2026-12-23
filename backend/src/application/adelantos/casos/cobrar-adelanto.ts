import {
  debeAvisarVencimiento, ESTADOS_ABIERTOS, exigeAdelanto, montoAdelanto, type CuentaCobro, type PagoAdelanto,
} from "../../../domain/adelantos/adelanto.js";
import { ErrorReglaNegocio } from "../../../domain/compartido/error-dominio.js";
import type { RepositorioReservas } from "../../../domain/reservas/repositorio-reservas.js";
import type { ColaTareas } from "../../compartido/puertos/cola-tareas.js";
import type { GeneradorId } from "../../compartido/puertos/generador-id.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { PagoAdelantoDetalle, RepositorioAdelantos } from "../puertos/repositorio-adelantos.js";

export const TAREA_VENCE_ADELANTO = "adelanto-sin-comprobante";
export interface DatosTareaVenceAdelanto { barberiaId: string; pagoId: string; rechazos: number }

/** Lo que ve el cliente o el admin cuando cambia un adelanto. Se implementa en la mensajería. */
export interface NotificadorAdelantos {
  /** Llegó un comprobante: el admin debe revisarlo en su banco. */
  comprobante(pago: PagoAdelantoDetalle): Promise<void>;
  aprobado(pago: PagoAdelantoDetalle): Promise<void>;
  /** «No llegó»: se le pide al cliente otra foto con el nuevo plazo. */
  rechazado(pago: PagoAdelantoDetalle): Promise<void>;
  /** No mandó el comprobante a tiempo: se liberó el horario. */
  vencido(pago: PagoAdelantoDetalle): Promise<void>;
  qrPorVencer(cuenta: CuentaCobro): Promise<void>;
}

export interface DependenciasCobrarAdelanto {
  adelantos: RepositorioAdelantos;
  reservas: Pick<RepositorioReservas, "buscarPorId" | "actualizar">;
  cola: ColaTareas;
  ids: GeneradorId;
  reloj: Reloj;
  notificador?: NotificadorAdelantos;
  /** Avisos que fallan no deshacen el cambio. */
  alFallarAviso?: (error: unknown) => void;
}

export type ResultadoRevision = { resultado: "aprobado" | "rechazado"; pago: PagoAdelantoDetalle; confirmada: boolean }
  | { resultado: "ya-resuelto" | "cita-no-vigente"; pago: PagoAdelantoDetalle }
  | { resultado: "no-encontrado" };

/**
 * Adelanto sin pasarela: la cita queda pendiente con el horario apartado, el cliente paga con el QR y manda la foto,
 * y solo el admin, después de ver el dinero en su banco, confirma la cita.
 */
export class CobrarAdelanto {
  constructor(private readonly d: DependenciasCobrarAdelanto) {}

  /** Los avisos viven en la mensajería, que se compone después: se conectan aquí. */
  conNotificador(notificador: NotificadorAdelantos): this {
    this.d.notificador = notificador;
    return this;
  }

  /** Con el cobro activo y un QR vigente. Aprovecha para avisar una vez que el QR está por vencer. */
  async exige(barberiaId: string): Promise<boolean> {
    const cuenta = await this.d.adelantos.cuenta(barberiaId);
    const ahora = this.d.reloj.ahora();
    if (debeAvisarVencimiento(cuenta, ahora) && this.d.notificador) {
      await this.d.adelantos.marcarAvisoVencimiento(barberiaId, ahora);
      await this.avisar(() => this.d.notificador!.qrPorVencer(cuenta));
    }
    return exigeAdelanto(cuenta, ahora);
  }

  /** La cita recién creada espera su adelanto. Devuelve null si la barbería no cobra adelantos. */
  async abrir(r: { barberiaId: string; reservaId: string; precioCentavos: number; moneda: string }): Promise<PagoAdelanto | null> {
    const cuenta = await this.d.adelantos.cuenta(r.barberiaId);
    const ahora = this.d.reloj.ahora();
    if (!exigeAdelanto(cuenta, ahora) || r.precioCentavos <= 0) return null;
    const pago: PagoAdelanto = {
      id: this.d.ids.nuevo(), barberiaId: r.barberiaId, reservaId: r.reservaId, moneda: r.moneda,
      montoCentavos: montoAdelanto(r.precioCentavos, cuenta.ajustes.porcentaje), estado: "esperando",
      venceEn: new Date(+ahora + cuenta.ajustes.minutosPlazo * 60_000), rechazos: 0,
      comprobanteClave: null, comprobanteEn: null, revisadoEn: null, creadoEn: ahora,
    };
    await this.d.adelantos.crearPago(pago);
    await this.programarVencimiento(pago);
    return pago;
  }

  /** La cita no se puede confirmar por el cliente mientras su adelanto no esté verificado. */
  async pendiente(barberiaId: string, reservaId: string): Promise<boolean> {
    const pago = await this.d.adelantos.deReserva(barberiaId, reservaId);
    return !!pago && ESTADOS_ABIERTOS.includes(pago.estado);
  }

  abiertoDelCliente(barberiaId: string, telefono: string): Promise<PagoAdelantoDetalle | null> {
    return this.d.adelantos.abiertoDelCliente(barberiaId, telefono);
  }

  /** El cliente mandó la foto (ya guardada en `clave`): pasa a revisión y se le avisa al admin. Otra foto reemplaza a la anterior. */
  async recibirComprobante(barberiaId: string, pagoId: string, clave: string): Promise<PagoAdelantoDetalle | null> {
    const ahora = this.d.reloj.ahora();
    if (!await this.d.adelantos.cambiar(barberiaId, pagoId, ESTADOS_ABIERTOS,
      { estado: "en_revision", comprobanteClave: clave, comprobanteEn: ahora })) return null;
    const pago = await this.d.adelantos.pago(barberiaId, pagoId);
    if (pago && this.d.notificador) await this.avisar(() => this.d.notificador!.comprobante(pago));
    return pago;
  }

  /** El admin vio (o no) el dinero en su banco. `revisadoPorId`: usuario del panel, o null desde WhatsApp. */
  async revisar(barberiaId: string, pagoId: string, aprobado: boolean, revisadoPorId: string | null): Promise<ResultadoRevision> {
    const pago = await this.d.adelantos.pago(barberiaId, pagoId);
    if (!pago) return { resultado: "no-encontrado" };
    if (!ESTADOS_ABIERTOS.includes(pago.estado)) return { resultado: "ya-resuelto", pago };
    const ahora = this.d.reloj.ahora();
    const reserva = await this.d.reservas.buscarPorId(barberiaId, pago.reservaId);
    if (!reserva || reserva.estado !== "PENDIENTE" || reserva.horario.empiezaAntesDe(ahora)) {
      if (reserva?.estado === "CONFIRMADA" && aprobado) {
        // La confirmaron a mano en la agenda: el adelanto igual queda registrado.
        await this.d.adelantos.cambiar(barberiaId, pagoId, ESTADOS_ABIERTOS, { estado: "aprobado", revisadoEn: ahora, revisadoPorId });
        return { resultado: "aprobado", pago: { ...pago, estado: "aprobado" }, confirmada: true };
      }
      await this.d.adelantos.cambiar(barberiaId, pagoId, ESTADOS_ABIERTOS, { estado: "cancelado", revisadoEn: ahora, revisadoPorId });
      return { resultado: "cita-no-vigente", pago };
    }

    if (!aprobado) {
      const cuenta = await this.d.adelantos.cuenta(barberiaId);
      const cambios = { estado: "esperando" as const, rechazos: pago.rechazos + 1, venceEn: new Date(+ahora + cuenta.ajustes.minutosPlazo * 60_000),
        revisadoEn: ahora, revisadoPorId };
      if (!await this.d.adelantos.cambiar(barberiaId, pagoId, ESTADOS_ABIERTOS, cambios)) return { resultado: "ya-resuelto", pago };
      const nuevo = { ...pago, ...cambios };
      await this.programarVencimiento(nuevo);
      if (this.d.notificador) await this.avisar(() => this.d.notificador!.rechazado(nuevo));
      return { resultado: "rechazado", pago: nuevo, confirmada: false };
    }

    if (!await this.d.adelantos.cambiar(barberiaId, pagoId, ESTADOS_ABIERTOS, { estado: "aprobado", revisadoEn: ahora, revisadoPorId })) {
      return { resultado: "ya-resuelto", pago };
    }
    let confirmada = true;
    try {
      reserva.confirmar(ahora);
      await this.d.reservas.actualizar(reserva);
    } catch (error) {
      if (!(error instanceof ErrorReglaNegocio)) throw error;
      confirmada = false;
    }
    const aprobadoPago = { ...pago, estado: "aprobado" as const, revisadoEn: ahora };
    if (this.d.notificador) await this.avisar(() => this.d.notificador!.aprobado(aprobadoPago));
    return { resultado: "aprobado", pago: aprobadoPago, confirmada };
  }

  /** Pasó el plazo sin comprobante: se libera el horario. Un rechazo posterior programó otro vencimiento. */
  async vencer({ barberiaId, pagoId, rechazos }: DatosTareaVenceAdelanto): Promise<void> {
    const pago = await this.d.adelantos.pago(barberiaId, pagoId);
    const ahora = this.d.reloj.ahora();
    if (!pago || pago.estado !== "esperando" || pago.rechazos !== rechazos || pago.venceEn > ahora) return;
    const reserva = await this.d.reservas.buscarPorId(barberiaId, pago.reservaId);
    if (!reserva || reserva.estado !== "PENDIENTE") {
      await this.d.adelantos.cambiar(barberiaId, pagoId, ["esperando"], { estado: "cancelado" });
      return;
    }
    if (!await this.d.adelantos.cambiar(barberiaId, pagoId, ["esperando"], { estado: "vencido" })) return;
    try {
      reserva.cancelar(ahora);
      await this.d.reservas.actualizar(reserva);
    } catch (error) {
      if (!(error instanceof ErrorReglaNegocio)) throw error;
      return;
    }
    if (this.d.notificador) await this.avisar(() => this.d.notificador!.vencido({ ...pago, estado: "vencido" }));
  }

  private programarVencimiento(p: Pick<PagoAdelanto, "id" | "barberiaId" | "venceEn" | "rechazos">): Promise<void> {
    const datos: DatosTareaVenceAdelanto = { barberiaId: p.barberiaId, pagoId: p.id, rechazos: p.rechazos };
    return this.d.cola.encolar(TAREA_VENCE_ADELANTO, datos, { ejecutarEn: p.venceEn, claveUnica: `adelanto:${p.id}:${p.rechazos}` });
  }

  private async avisar(enviar: () => Promise<void>): Promise<void> {
    try {
      await enviar();
    } catch (error) {
      this.d.alFallarAviso?.(error);
    }
  }
}
