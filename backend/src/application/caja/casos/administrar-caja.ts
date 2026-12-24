import { diferenciaAlContar, efectivoEsperado, type MotivoSalida, type MotivoSalidaManual } from "../../../domain/caja/caja.js";
import { Dinero } from "../../../domain/compartido/dinero.js";
import { ErrorConflicto, ErrorNoEncontrado, ErrorReglaNegocio, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { resumirDia, situacionCita } from "../../../domain/caja/dia-caja.js";
import { etiquetaHora, fechaLocal, instanteDesdeHoraLocal, minutoLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { CajaDto, MovimientoCajaDto, ResumenDiaDto, VistaCajaDto } from "../dto/caja.dto.js";
import type { ConsultasDiaCaja } from "../puertos/consultas-dia-caja.js";
import type { NotificadorCaja } from "../puertos/notificador-caja.js";
import type { CajaLeida, RepositorioCaja } from "../puertos/repositorio-caja.js";
import type { RepositorioCobros } from "../puertos/repositorio-cobros.js";

/** Hasta cuántos días atrás se muestran citas atendidas sin cobrar. */
const DIAS_POR_COBRAR = 7;
/** Tope de un monto de caja: Bs 100 000. */
const MONTO_MAX_CENTAVOS = 10_000_000;
const TITULOS_SALIDA: Record<MotivoSalida, string> = {
  adelanto: "Adelanto",
  insumos: "Compra de insumos",
  otro: "Otra salida",
  devolucion: "Devolución a cliente",
};

export interface DependenciasCaja {
  caja: RepositorioCaja;
  cobros: Pick<RepositorioCobros, "porCobrar" | "barberoActivo">;
  dia: ConsultasDiaCaja;
  notificador: NotificadorCaja;
  auditoria: RegistroAuditoria;
  reloj: Reloj;
}

export interface DatosSalida {
  motivo: MotivoSalidaManual;
  barberoId: string | null;
  montoCentavos: number;
  nota: string | null;
}

/** La caja de efectivo del día: abrir, sacar, contar y cerrar. */
export class AdministrarCaja {
  constructor(private readonly d: DependenciasCaja) {}

  async ver(barberiaId: string): Promise<VistaCajaDto> {
    const barberia = await this.barberia(barberiaId);
    const desde = new Date(this.d.reloj.ahora().getTime() - DIAS_POR_COBRAR * 86_400_000);
    const hoy = this.hoy(barberia.zonaHoraria);
    const [caja, porCobrar, dia] = await Promise.all([
      this.d.caja.actual(barberiaId), this.d.cobros.porCobrar(barberiaId, desde), this.d.dia.dia(barberiaId, hoy.desde, hoy.hasta),
    ]);
    const dinero = (c: number) => Dinero.deCentavos(c, barberia.moneda).formatear();
    return {
      moneda: barberia.moneda,
      caja: caja ? await this.aDto(caja, barberia) : null,
      porCobrar: porCobrar.map((c) => ({ ...c, inicio: c.inicio.toISOString(), precioTexto: dinero(c.precioCentavos) })),
      hoy: resumenDto(dia, dinero),
    };
  }

  /** El día local de la barbería, de medianoche a medianoche. */
  private hoy(zona: string): { desde: Date; hasta: Date } {
    const fecha = fechaLocal(this.d.reloj.ahora(), zona);
    return { desde: instanteDesdeHoraLocal(fecha, 0, zona), hasta: instanteDesdeHoraLocal(sumarDias(fecha, 1), 0, zona) };
  }

  /** Resumen de una caja (para el aviso al dueño). */
  async resumen(barberiaId: string, cajaId: string): Promise<{ barberia: string; zonaHoraria: string; caja: CajaDto } | null> {
    const [barberia, caja] = await Promise.all([this.d.caja.barberia(barberiaId), this.d.caja.porId(barberiaId, cajaId)]);
    if (!barberia || !caja) return null;
    return { barberia: barberia.nombre, zonaHoraria: barberia.zonaHoraria, caja: await this.aDto(caja, barberia) };
  }

  async abrir(actor: Actor, barberiaId: string, inicialCentavos: number): Promise<VistaCajaDto> {
    const barberia = await this.barberia(barberiaId);
    validarMonto(inicialCentavos, 0, "El cambio inicial no es válido");
    // Lo cobrado hoy antes de abrir (y los registros rápidos pendientes) entra en esta caja.
    const caja = await this.d.caja.abrir({
      barberiaId, inicialCentavos, abiertaPorId: actor.administradorId, en: this.d.reloj.ahora(), sueltosDesde: this.hoy(barberia.zonaHoraria).desde,
    });
    await this.auditar(actor, barberiaId, caja.id, "caja.abrir", { inicialCentavos });
    return this.ver(barberiaId);
  }

  async salida(actor: Actor, barberiaId: string, datos: DatosSalida): Promise<VistaCajaDto> {
    const caja = await this.abiertaOError(barberiaId);
    validarMonto(datos.montoCentavos, 1, "Escribe un monto válido");
    let barberoId: string | null = null;
    if (datos.motivo === "adelanto") {
      if (!datos.barberoId || !(await this.d.cobros.barberoActivo(barberiaId, datos.barberoId))) {
        throw new ErrorValidacion("Elige a qué barbero se le da el adelanto");
      }
      barberoId = datos.barberoId;
    }
    const { esperadoCentavos } = await this.cuentas(caja);
    if (datos.montoCentavos > esperadoCentavos) throw new ErrorReglaNegocio("No hay tanto efectivo en la caja");
    const nota = datos.nota?.trim() || null;
    if (nota && nota.length > 120) throw new ErrorValidacion("La nota es muy larga (máximo 120 caracteres)");

    await this.d.caja.agregarSalida({
      cajaId: caja.id, motivo: datos.motivo, barberoId, montoCentavos: datos.montoCentavos, nota,
      registradoPorId: actor.administradorId, en: this.d.reloj.ahora(),
    });
    await this.auditar(actor, barberiaId, caja.id, "caja.salida", { motivo: datos.motivo, montoCentavos: datos.montoCentavos, barberoId });
    return this.ver(barberiaId);
  }

  async cerrar(actor: Actor, barberiaId: string, contadoCentavos: number): Promise<VistaCajaDto> {
    const caja = await this.abiertaOError(barberiaId);
    validarMonto(contadoCentavos, 0, "Escribe cuánto contaste");
    const { esperadoCentavos } = await this.cuentas(caja);
    await this.d.caja.cerrar(caja.id, { en: this.d.reloj.ahora(), cerradaPorId: actor.administradorId, esperadoCentavos, contadoCentavos });
    await this.auditar(actor, barberiaId, caja.id, "caja.cerrar", {
      esperadoCentavos, contadoCentavos, diferenciaCentavos: diferenciaAlContar(esperadoCentavos, contadoCentavos),
    });
    await this.d.notificador.cajaCerrada({ barberiaId, cajaId: caja.id });
    return this.ver(barberiaId);
  }

  /** Vuelve a abrir la última caja cerrada (por ejemplo, si se cerró antes de tiempo). */
  async reabrir(actor: Actor, barberiaId: string): Promise<VistaCajaDto> {
    const caja = await this.d.caja.actual(barberiaId);
    if (!caja) throw new ErrorNoEncontrado("No hay caja para volver a abrir");
    if (!caja.cerradaEn) throw new ErrorConflicto("La caja ya está abierta");
    await this.d.caja.reabrir(caja.id);
    await this.auditar(actor, barberiaId, caja.id, "caja.reabrir", {});
    return this.ver(barberiaId);
  }

  /** La caja abierta y el efectivo que debería tener (null si está cerrada). */
  async efectivoEnCaja(barberiaId: string): Promise<{ cajaId: string; esperadoCentavos: number } | null> {
    const caja = await this.d.caja.abierta(barberiaId);
    if (!caja) return null;
    const { esperadoCentavos } = await this.cuentas(caja);
    return { cajaId: caja.id, esperadoCentavos };
  }

  private async abiertaOError(barberiaId: string): Promise<CajaLeida> {
    await this.barberia(barberiaId);
    const caja = await this.d.caja.abierta(barberiaId);
    if (!caja) throw new ErrorReglaNegocio("Primero abre la caja");
    return caja;
  }

  private async barberia(barberiaId: string) {
    const barberia = await this.d.caja.barberia(barberiaId);
    if (!barberia) throw new ErrorNoEncontrado("La barbería no existe");
    return barberia;
  }

  private async cuentas(caja: CajaLeida) {
    const { cobros, salidas } = await this.d.caja.movimientos(caja.id);
    const suma = (montos: number[]) => montos.reduce((a, b) => a + b, 0);
    // El adelanto llegó antes por QR: en un cobro en efectivo solo el resto está en la caja.
    const efectivoCentavos = suma(cobros.filter((c) => c.metodo === "EFECTIVO").map((c) => c.cobradoCentavos - c.adelantoCentavos));
    const qrCentavos = suma(cobros.map((c) => c.metodo === "QR" ? c.cobradoCentavos : c.adelantoCentavos));
    const salidasCentavos = suma(salidas.map((s) => s.montoCentavos));
    const esperadoCentavos = efectivoEsperado({ inicialCentavos: caja.inicialCentavos, efectivoCentavos, salidasCentavos });
    return { cobros, salidas, efectivoCentavos, qrCentavos, salidasCentavos, esperadoCentavos };
  }

  private async aDto(caja: CajaLeida, barberia: { moneda: string; zonaHoraria: string }): Promise<CajaDto> {
    const c = await this.cuentas(caja);
    const dinero = (n: number) => Dinero.deCentavos(Math.abs(n), barberia.moneda).formatear();
    const hora = (en: Date) => etiquetaHora(minutoLocal(en, barberia.zonaHoraria));
    // Cerrada: lo que se calculó al cerrar (no cambia aunque luego se corrija algo).
    const esperado = caja.cerradaEn && caja.esperadoCentavos !== null ? caja.esperadoCentavos : c.esperadoCentavos;
    const diferencia = caja.contadoCentavos === null ? null : diferenciaAlContar(esperado, caja.contadoCentavos);

    const movimientos: MovimientoCajaDto[] = [
      ...c.cobros.map((m) => ({
        id: m.id, tipo: "cobro" as const, metodo: m.metodo, motivo: null,
        titulo: m.cliente ?? "Cliente",
        detalle: `${m.servicio} · ${m.barbero} · ${hora(m.creadoEn)}${m.adelantoCentavos > 0 ? ` · adelanto QR ${dinero(m.adelantoCentavos)}` : ""}`,
        montoCentavos: m.cobradoCentavos, montoTexto: dinero(m.cobradoCentavos), en: m.creadoEn.toISOString(),
      })),
      ...c.salidas.map((s) => ({
        id: s.id, tipo: "salida" as const, metodo: null, motivo: s.motivo,
        titulo: s.motivo === "adelanto" && s.barbero ? `Adelanto a ${s.barbero.nombre}` : TITULOS_SALIDA[s.motivo],
        detalle: [s.nota, hora(s.creadoEn)].filter(Boolean).join(" · "),
        montoCentavos: s.montoCentavos, montoTexto: dinero(s.montoCentavos), en: s.creadoEn.toISOString(),
      })),
    ].sort((a, b) => b.en.localeCompare(a.en));

    return {
      id: caja.id,
      abierta: caja.cerradaEn === null,
      abiertaEn: caja.abiertaEn.toISOString(),
      abiertaPor: caja.abiertaPor,
      cerradaEn: caja.cerradaEn?.toISOString() ?? null,
      cerradaPor: caja.cerradaPor,
      inicialCentavos: caja.inicialCentavos,
      efectivoCentavos: c.efectivoCentavos,
      qrCentavos: c.qrCentavos,
      salidasCentavos: c.salidasCentavos,
      esperadoCentavos: esperado,
      contadoCentavos: caja.contadoCentavos,
      diferenciaCentavos: diferencia,
      cobros: c.cobros.length,
      textos: {
        inicial: dinero(caja.inicialCentavos),
        efectivo: dinero(c.efectivoCentavos),
        qr: dinero(c.qrCentavos),
        salidas: dinero(c.salidasCentavos),
        esperado: dinero(esperado),
        contado: caja.contadoCentavos === null ? null : dinero(caja.contadoCentavos),
        diferencia: diferencia === null ? null : dinero(diferencia),
      },
      movimientos,
    };
  }

  private auditar(actor: Actor, barberiaId: string, cajaId: string, accion: string, detalles: Record<string, unknown>) {
    return this.d.auditoria.registrar(actor, { accion, entidad: "caja", entidadId: cajaId, barberiaId, detalles });
  }
}

function resumenDto(dia: Awaited<ReturnType<ConsultasDiaCaja["dia"]>>, dinero: (c: number) => string): ResumenDiaDto {
  const r = resumirDia(dia.cobros, dia.citas, dia.adelantosRecibidosCentavos);
  return {
    servicios: r.servicios, cobradoCentavos: r.cobradoCentavos, efectivoCentavos: r.efectivoCentavos, qrCentavos: r.qrCentavos,
    adelantosRecibidosCentavos: r.adelantosRecibidosCentavos, faltaCobrarCentavos: r.faltaCobrarCentavos,
    sinCaja: { ...r.sinCaja, texto: dinero(r.sinCaja.centavos) },
    textos: {
      cobrado: dinero(r.cobradoCentavos), efectivo: dinero(r.efectivoCentavos), qr: dinero(r.qrCentavos),
      adelantos: dinero(r.adelantosRecibidosCentavos), faltaCobrar: dinero(r.faltaCobrarCentavos),
    },
    porBarbero: r.porBarbero.map((b) => ({ ...b, textos: { cobrado: dinero(b.cobradoCentavos), comision: dinero(b.comisionCentavos) } })),
    agenda: [...dia.citas].sort((a, b) => a.inicio.getTime() - b.inicio.getTime()).map((c) => {
      const monto = c.cobradoCentavos ?? c.precioCentavos;
      return {
        reservaId: c.reservaId, inicio: c.inicio.toISOString(), cliente: c.dePaso ? "Cliente de paso" : c.cliente ?? "Cliente",
        servicio: c.servicio, barbero: c.barbero, situacion: situacionCita(c), montoCentavos: monto, montoTexto: dinero(monto),
        adelantoCentavos: c.adelantoCentavos,
      };
    }),
  };
}

function validarMonto(centavos: number, min: number, mensaje: string): void {
  if (!Number.isInteger(centavos) || centavos < min || centavos > MONTO_MAX_CENTAVOS) throw new ErrorValidacion(mensaje);
}
