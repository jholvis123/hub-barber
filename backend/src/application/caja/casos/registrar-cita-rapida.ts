import { Dinero } from "../../../domain/compartido/dinero.js";
import { ErrorNoAutorizado, ErrorNoEncontrado, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { MONTO_MAX_CITA_RAPIDA } from "../../../domain/guion-bot/cita-rapida-chat.js";
import { calcularCobro } from "../../../domain/pagos/comision.js";
import type { AdministrarReglas } from "../../barberias/casos/administrar-reglas.js";
import type { GeneradorId } from "../../compartido/puertos/generador-id.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { RepositorioAcuerdos } from "../../pagos/puertos/repositorio-acuerdos.js";
import type { RepositorioCaja } from "../puertos/repositorio-caja.js";
import type { OpcionesCitaRapida, RepositorioCitaRapida } from "../puertos/repositorio-cita-rapida.js";
import type { RepositorioCobros } from "../puertos/repositorio-cobros.js";

export interface DependenciasCitaRapida {
  repositorio: RepositorioCitaRapida;
  cobros: Pick<RepositorioCobros, "barberoActivo" | "comisionServicio">;
  caja: Pick<RepositorioCaja, "abierta">;
  acuerdos: Pick<RepositorioAcuerdos, "vigente">;
  reglas: Pick<AdministrarReglas, "obtener">;
  ids: GeneradorId;
  auditoria: RegistroAuditoria;
  reloj: Reloj;
}

export interface DatosCitaRapida {
  servicioId: string;
  barberoId: string;
  /** Lo que pagó el cliente: se guarda tal cual, aunque no sea el precio de lista. */
  montoCentavos: number;
  /** Id de la cita: el bot lo manda en su botón para que tocarlo dos veces no registre dos. */
  reservaId?: string;
}

export interface CitaRapidaDto {
  reservaId: string;
  servicio: string;
  barbero: string;
  cobradoTexto: string;
  comisionCentavos: number;
  comisionTexto: string;
  porcentajeComision: number;
  /** false: la caja estaba cerrada; el cobro entra en la próxima que se abra. */
  enCaja: boolean;
}

/**
 * Registro rápido de un cliente que llegó sin cita y ya fue atendido (panel o WhatsApp del dueño).
 * Guarda una cita atendida con el «cliente de paso» y su cobro en efectivo. El monto es el que dice el dueño,
 * sin descuentos; la comisión sale del acuerdo del barbero sobre ese monto. No mira horarios ni suma sellos.
 */
export class RegistrarCitaRapida {
  constructor(private readonly d: DependenciasCitaRapida) {}

  async opciones(actor: Actor, barberiaId: string): Promise<OpcionesCitaRapida> {
    exigirDueno(actor);
    const opciones = await this.d.repositorio.opciones(barberiaId);
    if (!opciones) throw new ErrorNoEncontrado("La barbería no existe");
    return opciones;
  }

  async ejecutar(actor: Actor, barberiaId: string, datos: DatosCitaRapida): Promise<CitaRapidaDto> {
    exigirDueno(actor);
    if (!Number.isInteger(datos.montoCentavos) || datos.montoCentavos <= 0 || datos.montoCentavos > MONTO_MAX_CITA_RAPIDA) {
      throw new ErrorValidacion("Escribe cuánto pagó el cliente");
    }
    const opciones = await this.d.repositorio.opciones(barberiaId);
    if (!opciones) throw new ErrorNoEncontrado("La barbería no existe");
    const servicio = opciones.servicios.find((s) => s.id === datos.servicioId);
    if (!servicio) throw new ErrorValidacion("Elige un servicio activo de la barbería");
    const barbero = await this.d.cobros.barberoActivo(barberiaId, datos.barberoId);
    if (!barbero) throw new ErrorValidacion("Elige un barbero activo de la barbería");

    const ahora = this.d.reloj.ahora();
    const [reglas, acuerdo, caja, porcentajeServicio] = await Promise.all([
      this.d.reglas.obtener(barberiaId),
      this.d.acuerdos.vigente(barberiaId, datos.barberoId, ahora),
      this.d.caja.abierta(barberiaId),
      this.d.cobros.comisionServicio(barberiaId, servicio.id),
    ]);
    const calculo = calcularCobro(
      { precioCentavos: datos.montoCentavos, descuentoCentavos: 0, descuentoPor: null, servicioId: servicio.id, porcentajeServicio },
      acuerdo,
      reglas.pagos.baseComision,
    );
    const reservaId = datos.reservaId ?? this.d.ids.nuevo();
    // Ya terminó: la cita va desde hace lo que dura el servicio hasta ahora.
    const inicio = new Date(+ahora - servicio.duracionMin * 60_000);
    await this.d.repositorio.registrar({
      reservaId,
      barberiaId,
      barberoId: datos.barberoId,
      servicioId: servicio.id,
      inicio,
      fin: ahora,
      cobro: {
        cajaId: caja?.id ?? null,
        metodo: "EFECTIVO",
        precioCentavos: datos.montoCentavos,
        descuentoCentavos: 0,
        descuentoPor: null,
        ...calculo,
        adelantoCentavos: 0,
        modalidad: acuerdo?.modalidad ?? null,
        registradoPorId: actor.administradorId,
        creadoEn: ahora,
      },
    });
    await this.d.auditoria.registrar(actor, {
      accion: "reserva.cita_rapida",
      entidad: "reserva",
      entidadId: reservaId,
      barberiaId,
      detalles: { servicio: servicio.nombre, atendio: barbero, cobradoCentavos: calculo.cobradoCentavos, comisionCentavos: calculo.comisionCentavos },
    });
    const dinero = (c: number) => Dinero.deCentavos(c, opciones.moneda).formatear();
    return {
      reservaId,
      servicio: servicio.nombre,
      barbero,
      cobradoTexto: dinero(calculo.cobradoCentavos),
      comisionCentavos: calculo.comisionCentavos,
      comisionTexto: dinero(calculo.comisionCentavos),
      porcentajeComision: calculo.porcentajeComision,
      enCaja: caja !== null,
    };
  }
}

/** Solo el dueño de la barbería (o el superadmin, que no lleva rol de barbería). */
function exigirDueno(actor: Actor): void {
  if (actor.rol && actor.rol !== "DUENO") throw new ErrorNoAutorizado("Solo el dueño puede registrar una cita rápida");
}
