import type { Actor } from "../../../../../compartido/aplicacion/dto/actor.js";
import type { RegistroAuditoria } from "../../../../../compartido/aplicacion/puertos/registro-auditoria.js";
import type { Reloj } from "../../../../../compartido/aplicacion/puertos/reloj.js";
import { ErrorNoEncontrado } from "../../../../../compartido/dominio/errores/error-dominio.js";
import { validarBloqueo } from "../../../dominio/objetos-valor/bloqueo.js";
import { type FranjaSemanal, validarHorarioSemanal } from "../../../dominio/objetos-valor/horario-semanal.js";
import type { BloqueoCreadoDto, BloqueoDto, FranjaDto } from "../../dto/horario-admin.dto.js";
import type { BloqueoLeido, RepositorioHorariosAdmin } from "../../puertos/repositorio-horarios-admin.js";

/** Horario semanal y bloqueos de cada barbero. La disponibilidad de la web se calcula con esto. */
export class AdministrarHorarios {
  constructor(
    private readonly deps: { repositorio: RepositorioHorariosAdmin; auditoria: RegistroAuditoria; reloj: Reloj },
  ) {}

  async horario(barberiaId: string, barberoId: string): Promise<FranjaDto[]> {
    await this.comprobar(barberiaId, barberoId);
    return this.deps.repositorio.horario(barberoId);
  }

  /** Las reservas ya hechas se mantienen aunque queden fuera del horario nuevo. */
  async reemplazarHorario(actor: Actor, barberiaId: string, barberoId: string, franjas: FranjaSemanal[]): Promise<FranjaDto[]> {
    await this.comprobar(barberiaId, barberoId);
    const validas = validarHorarioSemanal(franjas);
    await this.deps.repositorio.reemplazarHorario(barberoId, validas);
    await this.deps.auditoria.registrar(actor, { accion: "barbero.horario", entidad: "barbero", entidadId: barberoId, barberiaId, detalles: { franjas: validas } });
    return validas;
  }

  async bloqueos(barberiaId: string, barberoId: string): Promise<BloqueoDto[]> {
    await this.comprobar(barberiaId, barberoId);
    return (await this.deps.repositorio.bloqueos(barberoId, this.deps.reloj.ahora())).map(aDto);
  }

  async crearBloqueo(
    actor: Actor,
    barberiaId: string,
    barberoId: string,
    datos: { inicio: Date; fin: Date; motivo?: string | null },
  ): Promise<BloqueoCreadoDto> {
    await this.comprobar(barberiaId, barberoId);
    const bloqueo = validarBloqueo(datos.inicio, datos.fin, this.deps.reloj.ahora(), datos.motivo);
    const id = await this.deps.repositorio.crearBloqueo(barberoId, bloqueo);
    const reservasAfectadas = await this.deps.repositorio.reservasActivasEntre(barberoId, bloqueo.inicio, bloqueo.fin);
    await this.deps.auditoria.registrar(actor, {
      accion: "barbero.bloqueo-crear",
      entidad: "bloqueo",
      entidadId: id,
      barberiaId,
      detalles: { barberoId, inicio: bloqueo.inicio.toISOString(), fin: bloqueo.fin.toISOString(), motivo: bloqueo.motivo, reservasAfectadas },
    });
    return { ...aDto({ id, ...bloqueo }), reservasAfectadas };
  }

  async eliminarBloqueo(actor: Actor, barberiaId: string, barberoId: string, bloqueoId: string): Promise<void> {
    await this.comprobar(barberiaId, barberoId);
    if (!(await this.deps.repositorio.eliminarBloqueo(barberoId, bloqueoId))) throw new ErrorNoEncontrado("El bloqueo no existe");
    await this.deps.auditoria.registrar(actor, { accion: "barbero.bloqueo-eliminar", entidad: "bloqueo", entidadId: bloqueoId, barberiaId, detalles: { barberoId } });
  }

  private async comprobar(barberiaId: string, barberoId: string) {
    if (!(await this.deps.repositorio.barberoExiste(barberiaId, barberoId))) throw new ErrorNoEncontrado("El barbero no existe");
  }
}

const aDto = (b: BloqueoLeido): BloqueoDto => ({ id: b.id, inicio: b.inicio.toISOString(), fin: b.fin.toISOString(), motivo: b.motivo });
