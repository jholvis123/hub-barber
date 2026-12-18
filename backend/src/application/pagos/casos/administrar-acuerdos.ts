import { ErrorNoEncontrado } from "../../../domain/compartido/error-dominio.js";
import { validarAcuerdo, type AcuerdoPago } from "../../../domain/pagos/acuerdo-pago.js";
import { instanteInicioPeriodoSiguiente } from "../../../domain/pagos/periodo.js";
import type { AdministrarReglas } from "../../barberias/casos/administrar-reglas.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { AcuerdoGuardado, RepositorioAcuerdos } from "../puertos/repositorio-acuerdos.js";

export interface AcuerdosBarbero {
  vigente: AcuerdoGuardado | null;
  /** Cambio que empieza el próximo periodo, si lo hay. */
  programado: AcuerdoGuardado | null;
}

export interface DependenciasAcuerdos {
  repositorio: RepositorioAcuerdos;
  reglas: Pick<AdministrarReglas, "obtener" | "exigir">;
  auditoria: RegistroAuditoria;
  reloj: Reloj;
}

/** El acuerdo de pago de cada barbero. */
export class AdministrarAcuerdos {
  constructor(private readonly d: DependenciasAcuerdos) {}

  async obtener(barberiaId: string, barberoId: string): Promise<AcuerdosBarbero> {
    await this.contexto(barberiaId, barberoId);
    const ahora = this.d.reloj.ahora();
    const [vigente, programado] = await Promise.all([
      this.d.repositorio.vigente(barberiaId, barberoId, ahora),
      this.d.repositorio.programado(barberiaId, barberoId, ahora),
    ]);
    return { vigente, programado };
  }

  /**
   * Guarda un acuerdo nuevo. Si las reglas no permiten cambios a mitad de periodo y ya había uno,
   * el nuevo empieza el próximo periodo; el primero rige desde ya.
   */
  async guardar(actor: Actor, barberiaId: string, barberoId: string, datos: AcuerdoPago): Promise<AcuerdosBarbero> {
    if (actor.rol) await this.d.reglas.exigir(barberiaId, actor.rol, "cambiarAcuerdos");
    const contexto = await this.contexto(barberiaId, barberoId);
    const reglas = await this.d.reglas.obtener(barberiaId);
    const acuerdo = validarAcuerdo(datos, reglas, new Set(contexto.serviciosIds));

    const ahora = this.d.reloj.ahora();
    const anterior = await this.d.repositorio.vigente(barberiaId, barberoId, ahora);
    const esperar = anterior !== null && !reglas.pagos.cambiosMitadPeriodo;
    const desde = esperar ? instanteInicioPeriodoSiguiente(ahora, reglas.pagos.periodo, contexto.zonaHoraria) : ahora;

    await this.d.repositorio.quitarProgramados(barberiaId, barberoId, ahora);
    await this.d.repositorio.agregar({ barberiaId, barberoId, acuerdo, desde, creadoPorId: actor.administradorId });
    await this.d.auditoria.registrar(actor, {
      accion: "barbero.acuerdo",
      entidad: "barbero",
      entidadId: barberoId,
      barberiaId,
      detalles: { modalidad: acuerdo.modalidad, desde: desde.toISOString() },
    });
    return this.obtener(barberiaId, barberoId);
  }

  private async contexto(barberiaId: string, barberoId: string) {
    const contexto = await this.d.repositorio.contexto(barberiaId, barberoId);
    if (!contexto) throw new ErrorNoEncontrado("El barbero no existe");
    return contexto;
  }
}
