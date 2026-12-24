import type { PeriodoPago } from "../../../domain/barberias/reglas-barberia.js";
import { Dinero } from "../../../domain/compartido/dinero.js";
import { ErrorConflicto, ErrorNoAutorizado, ErrorNoEncontrado, ErrorReglaNegocio, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { fechaLocal, instanteDesdeHoraLocal, sumarDias } from "../../../domain/compartido/zona-horaria.js";
import { calcularLiquidacion, textoAcuerdo, type CalculoLiquidacion, type LineaLiquidacion } from "../../../domain/pagos/liquidacion.js";
import { diasEntre, etiquetaPeriodo, inicioPeriodoActual, inicioPeriodoSiguiente } from "../../../domain/pagos/periodo.js";
import type { AdministrarReglas } from "../../barberias/casos/administrar-reglas.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { AdministradorAutenticado } from "../../sesiones/dto/administrador.dto.js";
import {
  METODOS_PAGO_BARBERO,
  type LiquidacionDto,
  type MetodoPagoBarbero,
  type MisPagosDto,
  type MiTrabajoDto,
  type RangoTrabajo,
  type PagosEquipoDto,
  type PeriodoPagoDto,
} from "../dto/pagos.dto.js";
import { resumirTrabajo } from "../../../domain/pagos/trabajo-barbero.js";
import { diaSemana } from "../../../domain/compartido/zona-horaria.js";
import type { ConsultasTrabajoBarbero } from "../puertos/consultas-trabajo-barbero.js";
import type { BarberoLiquidable, CierreLeido, LiquidacionLeida, NuevaLiquidacion, PendientesLiquidar, RepositorioLiquidaciones } from "../puertos/repositorio-liquidaciones.js";

/** Periodos cerrados que se listan. */
const PERIODOS_HISTORIAL = 6;
const FALTAS_MAX = 31;

export interface DependenciasLiquidar {
  repositorio: RepositorioLiquidaciones;
  reglas: Pick<AdministrarReglas, "obtener" | "exigir">;
  auditoria: RegistroAuditoria;
  reloj: Reloj;
  /** Detalle de lo que hizo cada barbero (sin esto, «Mi trabajo» no está disponible). */
  trabajo?: ConsultasTrabajoBarbero;
}

interface Barberia {
  nombre: string;
  moneda: string;
  zonaHoraria: string;
}

/** Periodo abierto: empieza donde terminó el último cierre (o el periodo actual si nunca se cerró uno). */
interface PeriodoAbierto {
  periodo: PeriodoPago;
  desdeFecha: string;
  hastaFecha: string;
  desde: Date;
  hasta: Date;
  /** Lo creado antes de este instante entra en el periodo. */
  corte: Date;
  terminado: boolean;
  puedeCerrar: boolean;
}

/** Liquidación de los barberos: lo que va sumando cada uno, el cierre del periodo y el pago. */
export class LiquidarPagos {
  constructor(private readonly d: DependenciasLiquidar) {}

  /** Pagos del equipo: el periodo abierto, o uno cerrado si se pide su primer día. */
  async equipo(actor: Actor, barberiaId: string, desde?: string): Promise<PagosEquipoDto> {
    if (actor.rol) await this.d.reglas.exigir(barberiaId, actor.rol, "verGananciasTodos");
    const barberia = await this.barberia(barberiaId);
    const abierto = await this.periodoAbierto(barberiaId, barberia);
    const cierres = await this.d.repositorio.cierres(barberiaId, PERIODOS_HISTORIAL);
    const dinero = formateador(barberia.moneda);

    let periodo: PeriodoPagoDto;
    let liquidaciones: LiquidacionDto[];
    const cerrado = desde && desde !== abierto.desdeFecha ? cierres.find((c) => fechaLocal(c.desde, barberia.zonaHoraria) === desde) : undefined;
    if (desde && desde !== abierto.desdeFecha && !cerrado) throw new ErrorNoEncontrado("Ese periodo no existe");

    if (cerrado) {
      periodo = this.periodoCerradoDto(cerrado, barberia.zonaHoraria);
      liquidaciones = (await this.d.repositorio.liquidaciones(cerrado.id)).map((l) => liquidacionCerradaDto(l, dinero));
    } else {
      periodo = this.periodoAbiertoDto(abierto);
      liquidaciones = (await this.calcularAbierto(barberiaId, barberia, abierto)).map(({ barbero, nueva }) =>
        liquidacionAbiertaDto(barbero, nueva, dinero),
      );
    }

    const total = liquidaciones.reduce((a, l) => a + l.totalCentavos, 0);
    return {
      moneda: barberia.moneda,
      periodo,
      totalCentavos: total,
      totalTexto: dinero(total),
      servicios: liquidaciones.reduce((a, l) => a + l.servicios, 0),
      liquidaciones,
      periodos: [
        { desde: abierto.desdeFecha, etiqueta: etiquetaPeriodo(abierto.desdeFecha, abierto.hastaFecha), cerrado: false, totalTexto: "", pagadas: 0, liquidaciones: 0 },
        ...cierres.map((c) => {
          const desdeC = fechaLocal(c.desde, barberia.zonaHoraria);
          return {
            desde: desdeC,
            etiqueta: etiquetaPeriodo(desdeC, fechaLocal(c.hasta, barberia.zonaHoraria)),
            cerrado: true,
            totalTexto: dinero(c.totalCentavos),
            pagadas: c.pagadas,
            liquidaciones: c.liquidaciones,
          };
        }),
      ],
    };
  }

  /** Congela la liquidación de cada barbero. `faltas`: días sin permiso por barbero. */
  async cerrarPeriodo(actor: Actor, barberiaId: string, datos: { desde: string; faltas: Record<string, number> }): Promise<PagosEquipoDto> {
    if (actor.rol) await this.d.reglas.exigir(barberiaId, actor.rol, "verGananciasTodos");
    const barberia = await this.barberia(barberiaId);
    const abierto = await this.periodoAbierto(barberiaId, barberia);
    if (datos.desde !== abierto.desdeFecha) throw new ErrorConflicto("Ese periodo ya se cerró o cambió. Vuelve a cargar la página");
    if (!abierto.puedeCerrar) {
      throw new ErrorReglaNegocio(`Este periodo se puede cerrar desde su último día (${diaCorto(sumarDias(abierto.hastaFecha, -1))})`);
    }
    for (const [id, n] of Object.entries(datos.faltas)) {
      if (!Number.isInteger(n) || n < 0 || n > FALTAS_MAX) throw new ErrorValidacion("Las faltas deben ser un número de días válido");
      if (n > 0 && !id) throw new ErrorValidacion("Falta el barbero de las faltas");
    }

    const calculadas = await this.calcularAbierto(barberiaId, barberia, abierto, datos.faltas);
    const cierreId = await this.d.repositorio.cerrar({
      barberiaId,
      periodo: abierto.periodo,
      desde: abierto.desde,
      hasta: abierto.hasta,
      corte: abierto.corte,
      cerradoPorId: actor.administradorId,
      en: this.d.reloj.ahora(),
      liquidaciones: calculadas.map((c) => c.nueva),
    });
    const total = calculadas.reduce((a, c) => a + c.nueva.totalCentavos, 0);
    await this.d.auditoria.registrar(actor, {
      accion: "pagos.cierre",
      entidad: "cierre_periodo",
      entidadId: cierreId,
      barberiaId,
      detalles: { desde: abierto.desdeFecha, hasta: sumarDias(abierto.hastaFecha, -1), barberos: calculadas.length, totalCentavos: total },
    });
    return this.equipo(actor, barberiaId, abierto.desdeFecha);
  }

  async marcarPagada(actor: Actor, barberiaId: string, liquidacionId: string, metodo: MetodoPagoBarbero): Promise<void> {
    if (actor.rol) await this.d.reglas.exigir(barberiaId, actor.rol, "verGananciasTodos");
    if (!METODOS_PAGO_BARBERO.includes(metodo)) throw new ErrorValidacion("Elige cómo se le pagó");
    const hecho = await this.d.repositorio.marcarPagada(barberiaId, liquidacionId, {
      en: this.d.reloj.ahora(),
      pagadaPorId: actor.administradorId,
      metodo,
    });
    if (!hecho) throw new ErrorConflicto("Esa liquidación no existe o ya estaba pagada");
    await this.d.auditoria.registrar(actor, { accion: "pagos.pagada", entidad: "liquidacion", entidadId: liquidacionId, barberiaId, detalles: { metodo } });
  }

  /** "Mis pagos" del barbero: lo que va sumando y sus liquidaciones anteriores. */
  async misPagos(cuenta: AdministradorAutenticado): Promise<MisPagosDto> {
    const { rol, barberiaId, barberoId } = cuenta;
    if (rol !== "BARBERO" || !barberiaId || !barberoId) throw new ErrorNoAutorizado("No tienes acceso a estos pagos");
    await this.d.reglas.exigir(barberiaId, rol, "verGananciasPropias");
    const barberia = await this.barberia(barberiaId);
    const barbero = (await this.d.repositorio.barberos(barberiaId)).find((b) => b.id === barberoId);
    if (!barbero) throw new ErrorNoEncontrado("No encontramos tu ficha de barbero");

    const abierto = await this.periodoAbierto(barberiaId, barberia);
    const dinero = formateador(barberia.moneda);
    const [actual] = await this.calcularAbierto(barberiaId, barberia, abierto, {}, barbero);
    const historial = await this.d.repositorio.historial(barberiaId, barberoId, PERIODOS_HISTORIAL);
    return {
      moneda: barberia.moneda,
      periodo: this.periodoAbiertoDto(abierto),
      actual: liquidacionAbiertaDto(barbero, actual!.nueva, dinero),
      anteriores: historial.map((l) => ({
        ...liquidacionCerradaDto(l, dinero),
        etiqueta: etiquetaPeriodo(fechaLocal(l.cierre.desde, barberia.zonaHoraria), fechaLocal(l.cierre.hasta, barberia.zonaHoraria)),
      })),
    };
  }

  /** «Mi trabajo» del barbero: cada servicio que hizo, cuánto le toca de cada uno y el resumen por tipo de servicio. */
  async miTrabajo(cuenta: AdministradorAutenticado, rango: RangoTrabajo): Promise<MiTrabajoDto> {
    const { rol, barberiaId, barberoId } = cuenta;
    if (rol !== "BARBERO" || !barberiaId || !barberoId) throw new ErrorNoAutorizado("No tienes acceso a estos pagos");
    if (!this.d.trabajo) throw new ErrorNoEncontrado("El detalle del trabajo no está disponible");
    await this.d.reglas.exigir(barberiaId, rol, "verGananciasPropias");
    const barberia = await this.barberia(barberiaId);
    const zona = barberia.zonaHoraria;
    const hoy = fechaLocal(this.d.reloj.ahora(), zona);
    let desdeFecha: string, hastaFecha: string;
    if (rango === "periodo") {
      const abierto = await this.periodoAbierto(barberiaId, barberia);
      ({ desdeFecha, hastaFecha } = abierto);
    } else {
      desdeFecha = rango === "hoy" ? hoy : sumarDias(hoy, -diaSemana(hoy));
      hastaFecha = sumarDias(desdeFecha, rango === "hoy" ? 1 : 7);
    }
    const desde = instanteDesdeHoraLocal(desdeFecha, 0, zona);
    const hasta = instanteDesdeHoraLocal(hastaFecha, 0, zona);
    const [datos, acuerdos] = await Promise.all([
      this.d.trabajo.trabajo(barberiaId, barberoId, desde, hasta),
      this.d.repositorio.acuerdos(barberiaId, hasta, barberoId),
    ]);
    const resumen = resumirTrabajo(datos.hechos, datos.porAtender, datos.noVinieron);
    const dinero = formateador(barberia.moneda);
    const vigente = acuerdos.at(-1);
    return {
      rango, desde: desdeFecha, hasta: hastaFecha, zonaHoraria: zona,
      etiqueta: rango === "hoy" ? "Hoy" : etiquetaPeriodo(desdeFecha, hastaFecha),
      acuerdoTexto: textoAcuerdo(vigente ?? null, vigente?.sueldoCentavos ? dinero(vigente.sueldoCentavos) : null),
      resumen: {
        servicios: resumen.servicios,
        comisionTexto: dinero(resumen.comisionCentavos),
        cobradoTexto: dinero(resumen.cobradoCentavos),
        efectivoTexto: dinero(resumen.efectivoCentavos),
        qrTexto: dinero(resumen.qrCentavos),
        conCita: resumen.conCita,
        rapidas: resumen.rapidas,
        noVinieron: resumen.noVinieron,
        porAtender: resumen.porAtender,
      },
      porServicio: resumen.porServicio.map((g) => ({
        servicio: g.servicio, cantidad: g.cantidad, rapidas: g.rapidas,
        comisionCentavos: g.comisionCentavos, comisionTexto: dinero(g.comisionCentavos), cobradoTexto: dinero(g.cobradoCentavos),
      })),
      hechos: datos.hechos.map((h) => ({
        id: h.cobroId, inicio: h.inicio.toISOString(), servicio: h.servicio, cliente: h.cliente, rapida: h.rapida, metodo: h.metodo,
        precioTexto: dinero(h.precioCentavos), descuentoCentavos: h.descuentoCentavos, descuentoTexto: dinero(h.descuentoCentavos),
        cobradoTexto: dinero(h.cobradoCentavos), adelantoCentavos: h.adelantoCentavos, adelantoTexto: dinero(h.adelantoCentavos),
        porcentajeComision: h.porcentajeComision,
        comisionCentavos: h.comisionCentavos - h.comisionPerdidaCentavos, comisionTexto: dinero(h.comisionCentavos - h.comisionPerdidaCentavos),
        perdidaCentavos: h.comisionPerdidaCentavos, perdidaTexto: dinero(h.comisionPerdidaCentavos),
      })),
      porAtender: datos.porAtender.map((c) => ({
        id: c.reservaId, inicio: c.inicio.toISOString(), servicio: c.servicio, cliente: c.cliente, precioTexto: dinero(c.precioCentavos),
      })),
    };
  }

  // ── cálculo ──

  private async periodoAbierto(barberiaId: string, barberia: Barberia): Promise<PeriodoAbierto> {
    const zona = barberia.zonaHoraria;
    const [reglas, ultimo] = await Promise.all([this.d.reglas.obtener(barberiaId), this.d.repositorio.ultimoCierre(barberiaId)]);
    const periodo = reglas.pagos.periodo;
    const ahora = this.d.reloj.ahora();
    const desdeFecha = ultimo ? fechaLocal(ultimo.hasta, zona) : inicioPeriodoActual(ahora, periodo, zona);
    const desde = instanteDesdeHoraLocal(desdeFecha, 0, zona);
    const hastaFecha = inicioPeriodoSiguiente(desde, periodo, zona);
    const hasta = instanteDesdeHoraLocal(hastaFecha, 0, zona);
    const hoy = fechaLocal(ahora, zona);
    return {
      periodo,
      desdeFecha,
      hastaFecha,
      desde,
      hasta,
      // Incluye lo registrado en este mismo instante.
      corte: new Date(Math.min(ahora.getTime() + 1, hasta.getTime())),
      terminado: ahora >= hasta,
      puedeCerrar: hoy >= sumarDias(hastaFecha, -1),
    };
  }

  private async calcularAbierto(
    barberiaId: string,
    barberia: Barberia,
    abierto: PeriodoAbierto,
    faltas: Record<string, number> = {},
    solo?: BarberoLiquidable,
  ): Promise<{ barbero: BarberoLiquidable; nueva: NuevaLiquidacion }[]> {
    const [reglas, barberos, pendientes, acuerdos, ultimo] = await Promise.all([
      this.d.reglas.obtener(barberiaId),
      solo ? Promise.resolve([solo]) : this.d.repositorio.barberos(barberiaId),
      this.d.repositorio.pendientes(barberiaId, abierto.corte, solo?.id),
      this.d.repositorio.acuerdos(barberiaId, abierto.hasta, solo?.id),
      this.d.repositorio.ultimoCierre(barberiaId),
    ]);
    const saldos = new Map<string, number>();
    if (ultimo) for (const l of await this.d.repositorio.liquidaciones(ultimo.id)) if (l.totalCentavos < 0) saldos.set(l.barbero.id, l.totalCentavos);

    const dinero = formateador(barberia.moneda);
    const dias = diasEntre(abierto.desdeFecha, abierto.hastaFecha);
    // Entran los activos y los inactivos que tienen algo pendiente.
    const conPendientes = new Set([
      ...pendientes.cobros.map((c) => c.barberoId),
      ...pendientes.devoluciones.map((c) => c.barberoId),
      ...pendientes.adelantos.map((c) => c.barberoId),
      ...saldos.keys(),
    ]);
    const tramosDe = (barberoId: string) => {
      // El acuerdo vigente al empezar el periodo y los que empezaron dentro.
      const suyos = acuerdos.filter((a) => a.barberoId === barberoId);
      return suyos.slice(Math.max(0, suyos.findLastIndex((a) => a.desde <= abierto.desde)));
    };
    // Entra también el que se dio de baja dentro del periodo y tenía sueldo: le toca hasta ese día.
    const bajaConSueldo = (b: BarberoLiquidable) => !b.activo && !!b.inactivoDesde && b.inactivoDesde > abierto.desde
      && tramosDe(b.id).some((t) => t.sueldoCentavos > 0 && (t.modalidad === "sueldo" || t.modalidad === "mixta"));
    return barberos
      .filter((b) => b.activo || conPendientes.has(b.id) || bajaConSueldo(b))
      .map((barbero) => {
        const propios = <T extends { barberoId: string }>(lista: T[]) => lista.filter((x) => x.barberoId === barbero.id);
        const tramos = tramosDe(barbero.id);
        const calculo = calcularLiquidacion({
          desde: abierto.desde,
          hasta: abierto.hasta,
          dias,
          tramos,
          cobros: propios(pendientes.cobros),
          devoluciones: propios(pendientes.devoluciones).map((dev) => ({
            comisionPerdidaCentavos: dev.comisionPerdidaCentavos,
            nota: `${dev.servicio}${dev.cliente ? ` de ${dev.cliente}` : ""} · ${diaCorto(fechaLocal(dev.creadoEn, barberia.zonaHoraria))}`,
          })),
          adelantosCentavos: propios(pendientes.adelantos).map((a) => a.montoCentavos),
          faltas: faltas[barbero.id] ?? 0,
          saldoAnteriorCentavos: saldos.get(barbero.id) ?? 0,
          reglas: reglas.pagos,
          bajaEn: barbero.activo ? null : barbero.inactivoDesde,
        });
        const vigente = tramos.at(-1) ?? null;
        const sueldo = vigente && vigente.sueldoCentavos > 0 ? dinero(vigente.sueldoCentavos) : null;
        return { barbero, nueva: { ...calculo, barberoId: barbero.id, acuerdoTexto: textoAcuerdo(vigente, sueldo), faltas: faltas[barbero.id] ?? 0 } };
      });
  }

  private periodoAbiertoDto(p: PeriodoAbierto): PeriodoPagoDto {
    const ultimoDia = sumarDias(p.hastaFecha, -1);
    return {
      desde: p.desdeFecha,
      hasta: ultimoDia,
      etiqueta: etiquetaPeriodo(p.desdeFecha, p.hastaFecha),
      periodo: p.periodo,
      cerrado: false,
      cerradoEn: null,
      terminado: p.terminado,
      puedeCerrar: p.puedeCerrar,
      cierraDesde: ultimoDia,
    };
  }

  private periodoCerradoDto(c: CierreLeido, zona: string): PeriodoPagoDto {
    const desde = fechaLocal(c.desde, zona);
    const hasta = fechaLocal(c.hasta, zona);
    return {
      desde,
      hasta: sumarDias(hasta, -1),
      etiqueta: etiquetaPeriodo(desde, hasta),
      periodo: c.periodo,
      cerrado: true,
      cerradoEn: c.cerradoEn.toISOString(),
      terminado: true,
      puedeCerrar: false,
      cierraDesde: sumarDias(hasta, -1),
    };
  }

  private async barberia(barberiaId: string): Promise<Barberia> {
    const barberia = await this.d.repositorio.barberia(barberiaId);
    if (!barberia) throw new ErrorNoEncontrado("La barbería no existe");
    return barberia;
  }
}

type Formato = (centavos: number) => string;

function formateador(moneda: string): Formato {
  return (centavos) => `${centavos < 0 ? "− " : ""}${Dinero.deCentavos(Math.abs(centavos), moneda).formatear()}`;
}

function lineasDto(lineas: LineaLiquidacion[], dinero: Formato) {
  return lineas.map((l) => ({
    ...l,
    montoTexto: l.montoCentavos === 0 ? "—" : l.montoCentavos > 0 ? `+ ${dinero(l.montoCentavos)}` : dinero(l.montoCentavos),
  }));
}

function liquidacionAbiertaDto(barbero: { id: string; nombre: string }, l: NuevaLiquidacion & CalculoLiquidacion, dinero: Formato): LiquidacionDto {
  return {
    id: null,
    barbero: { id: barbero.id, nombre: barbero.nombre },
    acuerdoTexto: l.acuerdoTexto,
    servicios: l.servicios,
    faltas: l.faltas,
    conSueldo: l.sueldoCentavos > 0,
    totalCentavos: l.totalCentavos,
    totalTexto: dinero(l.totalCentavos),
    debe: l.totalCentavos < 0,
    lineas: lineasDto(l.lineas, dinero),
    pagadaEn: null,
    metodoPago: null,
  };
}

function liquidacionCerradaDto(l: LiquidacionLeida, dinero: Formato): LiquidacionDto {
  return {
    id: l.id,
    barbero: l.barbero,
    acuerdoTexto: l.acuerdoTexto,
    servicios: l.servicios,
    faltas: l.faltas,
    conSueldo: l.sueldoCentavos > 0,
    totalCentavos: l.totalCentavos,
    totalTexto: dinero(l.totalCentavos),
    debe: l.totalCentavos < 0,
    lineas: lineasDto(l.lineas, dinero),
    pagadaEn: l.pagadaEn?.toISOString() ?? null,
    metodoPago: (METODOS_PAGO_BARBERO as readonly string[]).includes(l.metodoPago ?? "") ? (l.metodoPago as MetodoPagoBarbero) : null,
  };
}

/** "14/12" */
function diaCorto(fecha: string): string {
  return `${fecha.slice(8, 10)}/${fecha.slice(5, 7)}`;
}
