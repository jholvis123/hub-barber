import { Dinero } from "../../../domain/compartido/dinero.js";
import { ErrorConflicto, ErrorNoEncontrado, ErrorReglaNegocio, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { calcularCobro } from "../../../domain/pagos/comision.js";
import type { RepositorioReservas } from "../../../domain/reservas/repositorio-reservas.js";
import type { AdministrarReglas } from "../../barberias/casos/administrar-reglas.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { RepositorioAcuerdos } from "../../pagos/puertos/repositorio-acuerdos.js";
import type { CobroRegistradoDto, DatosCerrarCitaDto } from "../dto/caja.dto.js";
import type { RepositorioCaja } from "../puertos/repositorio-caja.js";
import type { RepositorioCobros } from "../puertos/repositorio-cobros.js";

export interface DependenciasCerrarCita {
  reservas: RepositorioReservas;
  cobros: RepositorioCobros;
  caja: Pick<RepositorioCaja, "abierta">;
  acuerdos: Pick<RepositorioAcuerdos, "vigente">;
  reglas: Pick<AdministrarReglas, "obtener" | "exigir">;
  auditoria: RegistroAuditoria;
  reloj: Reloj;
}

/**
 * Cierra una cita atendida en un solo paso: quién atendió, descuento, cómo pagó.
 * Si la cita seguía vigente la marca atendida; si ya estaba atendida (sin cobrar) solo registra el cobro.
 * La comisión se calcula con el acuerdo vigente y queda congelada.
 */
export class CerrarCita {
  constructor(private readonly d: DependenciasCerrarCita) {}

  async ejecutar(actor: Actor, barberiaId: string, reservaId: string, datos: DatosCerrarCitaDto): Promise<CobroRegistradoDto> {
    if (actor.rol) {
      await this.d.reglas.exigir(barberiaId, actor.rol, "cerrarCita");
      if (datos.descuentoCentavos > 0) await this.d.reglas.exigir(barberiaId, actor.rol, "aplicarDescuento");
    }

    const reserva = await this.d.reservas.buscarPorId(barberiaId, reservaId);
    if (!reserva) throw new ErrorNoEncontrado("La cita no existe");
    if (await this.d.cobros.yaCobrada(barberiaId, reservaId)) throw new ErrorConflicto("Esta cita ya se cobró");

    const ahora = this.d.reloj.ahora();
    const completar = reserva.estado !== "COMPLETADA";
    // Las reglas de la cita (no cobrar algo cancelado o que aún no empieza) las pone el dominio.
    if (completar) {
      if (reserva.estado === "CANCELADA" || reserva.estado === "NO_ASISTIO") {
        throw new ErrorReglaNegocio("Esta cita no se atendió: no se puede cobrar");
      }
      reserva.completar(ahora);
    }

    const nombreBarbero = await this.d.cobros.barberoActivo(barberiaId, datos.barberoId);
    if (!nombreBarbero) throw new ErrorValidacion("Elige un barbero activo de la barbería");

    const [reglas, acuerdo, caja] = await Promise.all([
      this.d.reglas.obtener(barberiaId),
      this.d.acuerdos.vigente(barberiaId, datos.barberoId, ahora),
      this.d.caja.abierta(barberiaId),
    ]);
    const descuentoPor = datos.descuentoCentavos > 0 ? datos.descuentoPor : null;
    const calculo = calcularCobro(
      { precioCentavos: reserva.precio.centavos, descuentoCentavos: datos.descuentoCentavos, descuentoPor, servicioId: reserva.servicioId },
      acuerdo,
      reglas.pagos.baseComision,
    );

    await this.d.cobros.registrar(
      {
        barberiaId,
        reservaId,
        barberoId: datos.barberoId,
        cajaId: caja?.id ?? null,
        metodo: datos.metodo,
        precioCentavos: reserva.precio.centavos,
        descuentoCentavos: datos.descuentoCentavos,
        descuentoPor,
        ...calculo,
        modalidad: acuerdo?.modalidad ?? null,
        registradoPorId: actor.administradorId,
        creadoEn: ahora,
      },
      completar,
    );
    await this.d.auditoria.registrar(actor, {
      accion: "reserva.cobro",
      entidad: "reserva",
      entidadId: reservaId,
      barberiaId,
      detalles: {
        metodo: datos.metodo,
        cobradoCentavos: calculo.cobradoCentavos,
        descuentoCentavos: datos.descuentoCentavos,
        comisionCentavos: calculo.comisionCentavos,
        atendio: nombreBarbero,
      },
    });

    const moneda = reserva.precio.moneda;
    return {
      reservaId,
      cobradoCentavos: calculo.cobradoCentavos,
      cobradoTexto: Dinero.deCentavos(calculo.cobradoCentavos, moneda).formatear(),
      comisionCentavos: calculo.comisionCentavos,
      comisionTexto: Dinero.deCentavos(calculo.comisionCentavos, moneda).formatear(),
      porcentajeComision: calculo.porcentajeComision,
      metodo: datos.metodo,
      enCaja: caja !== null,
    };
  }
}
