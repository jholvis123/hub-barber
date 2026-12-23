import type { Actor } from "../../compartido/seguridad/actor.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { Dinero } from "../../../domain/compartido/dinero.js";
import type { Reserva } from "../../../domain/reservas/reserva.js";
import type { RepositorioReservas } from "../../../domain/reservas/repositorio-reservas.js";
import type { AccionCita, AgendaDto, CitaAgendaDto } from "../dto/agenda-admin.dto.js";
import type { CitaAgendaLeida, ConsultasAgenda } from "../puertos/consultas-agenda.js";
import type { NotificadorReservas } from "../puertos/notificador-reservas.js";
import type { AdministrarReglas } from "../../barberias/casos/administrar-reglas.js";

/** Rango máximo que se puede pedir de una vez. */
const DIAS_MAX_RANGO = 31;

export interface DependenciasAgenda {
  consultas: ConsultasAgenda;
  reservas: RepositorioReservas;
  auditoria: RegistroAuditoria;
  notificador: Pick<NotificadorReservas, "reservaCanceladaPorBarberia" | "reservaConfirmada">;
  reloj: Reloj;
  /** Tabla de permisos de la barbería: quién puede cerrar citas. */
  permisos?: Pick<AdministrarReglas, "exigir">;
}

/** La agenda de citas del panel: verlas y anotar qué pasó con cada una. */
export class AdministrarAgenda {
  constructor(private readonly d: DependenciasAgenda) {}

  async listar(barberiaId: string, filtro: { desde: Date; hasta: Date; barberoId?: string }): Promise<AgendaDto> {
    if (filtro.hasta <= filtro.desde) throw new ErrorValidacion("El fin del rango debe ser posterior al inicio");
    if (filtro.hasta.getTime() - filtro.desde.getTime() > DIAS_MAX_RANGO * 86_400_000) {
      throw new ErrorValidacion(`Pide como máximo ${DIAS_MAX_RANGO} días a la vez`);
    }
    const barberia = await this.d.consultas.barberia(barberiaId);
    if (!barberia) throw new ErrorNoEncontrado("La barbería no existe");

    const citas = (await this.d.consultas.listar({ barberiaId, ...filtro })).map((f) => aDto(f, barberia.moneda));
    const contar = (...estados: string[]) => citas.filter((c) => estados.includes(c.estado)).length;
    const ingreso = citas
      .filter((c) => c.estado !== "CANCELADA" && c.estado !== "NO_ASISTIO")
      .reduce((total, c) => total + (c.cobro ? c.cobro.cobradoCentavos - c.cobro.devueltoCentavos : c.precioCentavos), 0);
    const cobrado = citas.reduce((total, c) => total + (c.cobro ? c.cobro.cobradoCentavos - c.cobro.devueltoCentavos : 0), 0);

    return {
      desde: filtro.desde.toISOString(),
      hasta: filtro.hasta.toISOString(),
      citas,
      resumen: {
        total: citas.length,
        vigentes: contar("PENDIENTE", "CONFIRMADA"),
        completadas: contar("COMPLETADA"),
        noAsistio: contar("NO_ASISTIO"),
        canceladas: contar("CANCELADA"),
        ingresoEstimadoCentavos: ingreso,
        ingresoEstimadoTexto: Dinero.deCentavos(ingreso, barberia.moneda).formatear(),
        porCobrar: citas.filter((c) => c.estado === "COMPLETADA" && !c.cobro).length,
        cobradoCentavos: cobrado,
        cobradoTexto: Dinero.deCentavos(cobrado, barberia.moneda).formatear(),
      },
    };
  }

  /** Aplica una acción con las reglas del dominio (no se cancela lo que ya empezó, etc.). */
  async cambiarEstado(actor: Actor, barberiaId: string, reservaId: string, accion: AccionCita): Promise<{ id: string; estado: string }> {
    // Cerrar una cita (vino o no vino) depende del rol según las reglas de la barbería.
    if (actor.rol && this.d.permisos && (accion === "completar" || accion === "no-asistio")) {
      await this.d.permisos.exigir(barberiaId, actor.rol, "cerrarCita");
    }
    return this.aplicarCambio(actor, barberiaId, reservaId, accion, {});
  }

  /**
   * El barbero o el dueño confirma o cancela desde el botón del aviso de WhatsApp. Quien escribe ya se
   * comprobó con su teléfono registrado en el equipo; la auditoría anota el rol y el origen.
   */
  async cambiarDesdeWhatsapp(barberiaId: string, reservaId: string, accion: "confirmar" | "cancelar" | "no-asistio",
    quien: { rol: "barbero" | "dueno" }): Promise<{ id: string; estado: string }> {
    return this.aplicarCambio(null, barberiaId, reservaId, accion, { origen: "whatsapp", rol: quien.rol });
  }

  private async aplicarCambio(actor: Actor | null, barberiaId: string, reservaId: string, accion: AccionCita,
    extra: Record<string, string>): Promise<{ id: string; estado: string }> {
    const reserva = await this.d.reservas.buscarPorId(barberiaId, reservaId);
    if (!reserva) throw new ErrorNoEncontrado("La cita no existe");
    const anterior = reserva.estado;
    aplicar(reserva, accion, this.d.reloj.ahora());
    if (reserva.estado !== anterior) {
      await this.d.reservas.actualizar(reserva);
      await this.d.auditoria.registrar(actor, {
        accion: `reserva.${accion}`,
        entidad: "reserva",
        entidadId: reservaId,
        barberiaId,
        detalles: { anterior, nuevo: reserva.estado, inicio: reserva.horario.inicio.toISOString(), ...extra },
      });
      if (accion === "cancelar") await this.d.notificador.reservaCanceladaPorBarberia({ barberiaId, reservaId });
      if (accion === "confirmar") await this.d.notificador.reservaConfirmada({ barberiaId, reservaId });
    }
    return { id: reserva.id, estado: reserva.estado };
  }
}

function aplicar(reserva: Reserva, accion: AccionCita, ahora: Date): void {
  switch (accion) {
    case "confirmar":
      return reserva.confirmar(ahora);
    case "cancelar":
      return reserva.cancelar(ahora);
    case "completar":
      return reserva.completar(ahora);
    case "no-asistio":
      return reserva.marcarNoAsistio(ahora);
  }
}

function aDto(f: CitaAgendaLeida, moneda: string): CitaAgendaDto {
  return {
    ...f,
    inicio: f.inicio.toISOString(),
    fin: f.fin.toISOString(),
    llegadaEn: f.llegadaEn?.toISOString() ?? null,
    creadoEn: f.creadoEn.toISOString(),
    precioTexto: Dinero.deCentavos(f.precioCentavos, moneda).formatear(),
    cobro: f.cobro
      ? {
          ...f.cobro,
          cobradoTexto: Dinero.deCentavos(f.cobro.cobradoCentavos, moneda).formatear(),
          comisionTexto: Dinero.deCentavos(f.cobro.comisionCentavos, moneda).formatear(),
          devueltoTexto: f.cobro.devueltoCentavos > 0 ? Dinero.deCentavos(f.cobro.devueltoCentavos, moneda).formatear() : null,
        }
      : null,
    adelanto: f.adelanto ? { ...f.adelanto, montoTexto: Dinero.deCentavos(f.adelanto.montoCentavos, moneda).formatear() } : null,
  };
}
