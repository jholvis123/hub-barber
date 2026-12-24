import type { EliminacionDto } from "../../compartido/dto/resultado-eliminacion.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import { type AlmacenArchivos, urlOpcional } from "../../compartido/puertos/almacen-archivos.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import type { AdministrarReglas } from "../../barberias/casos/administrar-reglas.js";
import { validarAcuerdo } from "../../../domain/pagos/acuerdo-pago.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { validarOrden } from "../../../domain/compartido/orden.js";
import { telefonoOpcional } from "../../../domain/compartido/telefono.js";
import { validarEspecialidad, validarNombreBarbero } from "../../../domain/barberos/reglas-barbero.js";
import type { BarberoAdminDto, CambiosBarbero, DatosBarbero } from "../dto/barbero-admin.dto.js";
import type { BarberoAdminLeido, FilaBarbero, RepositorioBarberosAdmin } from "../puertos/repositorio-barberos-admin.js";

interface Dependencias {
  repositorio: RepositorioBarberosAdmin;
  archivos: AlmacenArchivos;
  auditoria: RegistroAuditoria;
  reloj: Reloj;
  reglas: Pick<AdministrarReglas, "obtener" | "exigir">;
}

/** Equipo de una barbería. */
export class AdministrarBarberos {
  constructor(private readonly deps: Dependencias) {}

  async listar(barberiaId: string): Promise<BarberoAdminDto[]> {
    await this.comprobarBarberia(barberiaId);
    return (await this.deps.repositorio.listar(barberiaId, this.deps.reloj.ahora())).map((b) => this.aDto(b));
  }

  async obtener(barberiaId: string, barberoId: string): Promise<BarberoAdminDto> {
    return this.aDto(await this.uno(barberiaId, barberoId));
  }

  /** Agrega un barbero con su forma de pago: si algo no cuadra, no se guarda ninguno de los dos. */
  async crear(actor: Actor, barberiaId: string, datos: DatosBarbero): Promise<BarberoAdminDto> {
    await this.comprobarBarberia(barberiaId);
    if (actor.rol) await this.deps.reglas.exigir(barberiaId, actor.rol, "cambiarAcuerdos");
    if (!datos.acuerdo) throw new ErrorValidacion("Elige cómo se le paga al barbero");
    const acuerdo = validarAcuerdo(
      datos.acuerdo,
      await this.deps.reglas.obtener(barberiaId),
      new Set(await this.deps.repositorio.idsServicios(barberiaId, false)),
    );
    const fila: FilaBarbero = {
      nombre: validarNombreBarbero(datos.nombre),
      especialidad: validarEspecialidad(datos.especialidad),
      whatsapp: telefonoOpcional(datos.whatsapp),
      activo: true,
    };
    const servicioIds = datos.servicioIds
      ? await this.serviciosValidos(barberiaId, datos.servicioIds)
      : await this.deps.repositorio.idsServicios(barberiaId, true);
    const id = await this.deps.repositorio.crear(barberiaId, fila, servicioIds, {
      acuerdo,
      desde: this.deps.reloj.ahora(),
      creadoPorId: actor.administradorId,
    });
    await this.deps.auditoria.registrar(actor, {
      accion: "barbero.crear",
      entidad: "barbero",
      entidadId: id,
      barberiaId,
      detalles: { ...fila, servicioIds, modalidad: acuerdo.modalidad },
    });
    return this.obtener(barberiaId, id);
  }

  async actualizar(actor: Actor, barberiaId: string, barberoId: string, cambios: CambiosBarbero): Promise<BarberoAdminDto> {
    await this.uno(barberiaId, barberoId);
    const fila: Partial<FilaBarbero> = {};
    if (cambios.nombre !== undefined) fila.nombre = validarNombreBarbero(cambios.nombre);
    if (cambios.especialidad !== undefined) fila.especialidad = validarEspecialidad(cambios.especialidad);
    if (cambios.whatsapp !== undefined) fila.whatsapp = telefonoOpcional(cambios.whatsapp);
    if (cambios.activo !== undefined) fila.activo = cambios.activo;
    await this.deps.repositorio.actualizar(barberiaId, barberoId, fila);
    await this.deps.auditoria.registrar(actor, { accion: "barbero.actualizar", entidad: "barbero", entidadId: barberoId, barberiaId, detalles: { cambios: fila } });
    return this.obtener(barberiaId, barberoId);
  }

  /** Sin historial se borra; con historial se archiva y sus citas y pagos se conservan. */
  async eliminar(actor: Actor, barberiaId: string, barberoId: string): Promise<EliminacionDto> {
    const hecho = await this.deps.repositorio.eliminar(barberiaId, barberoId);
    if (!hecho) throw new ErrorNoEncontrado("El barbero no existe");
    await this.deps.auditoria.registrar(actor, {
      accion: "barbero.eliminar", entidad: "barbero", entidadId: barberoId, barberiaId, detalles: { resultado: hecho.resultado },
    });
    const carpeta = `barberias/${barberiaId}/barberos/${barberoId}/`;
    await Promise.allSettled([...new Set(hecho.claves)].filter((clave) => clave.startsWith(carpeta))
      .map((clave) => this.deps.archivos.eliminar(clave)));
    return { resultado: hecho.resultado };
  }

  async asignarServicios(actor: Actor, barberiaId: string, barberoId: string, servicioIds: string[]): Promise<BarberoAdminDto> {
    await this.uno(barberiaId, barberoId);
    const validos = await this.serviciosValidos(barberiaId, servicioIds);
    await this.deps.repositorio.asignarServicios(barberoId, validos);
    await this.deps.auditoria.registrar(actor, { accion: "barbero.servicios", entidad: "barbero", entidadId: barberoId, barberiaId, detalles: { servicioIds: validos } });
    return this.obtener(barberiaId, barberoId);
  }

  async ordenar(actor: Actor, barberiaId: string, ids: string[]): Promise<BarberoAdminDto[]> {
    const actuales = await this.listar(barberiaId);
    validarOrden(ids, actuales.map((b) => b.id));
    await this.deps.repositorio.ordenar(barberiaId, ids);
    await this.deps.auditoria.registrar(actor, { accion: "barbero.ordenar", entidad: "barbero", barberiaId, detalles: { ids } });
    return this.listar(barberiaId);
  }

  private async serviciosValidos(barberiaId: string, servicioIds: string[]): Promise<string[]> {
    const propios = new Set(await this.deps.repositorio.idsServicios(barberiaId, false));
    const unicos = [...new Set(servicioIds)];
    if (unicos.some((id) => !propios.has(id))) throw new ErrorValidacion("Algún servicio no pertenece a esta barbería");
    return unicos;
  }

  private async comprobarBarberia(barberiaId: string) {
    if (!(await this.deps.repositorio.barberiaExiste(barberiaId))) throw new ErrorNoEncontrado("La barbería no existe");
  }

  private async uno(barberiaId: string, barberoId: string): Promise<BarberoAdminLeido> {
    const b = await this.deps.repositorio.obtener(barberiaId, barberoId, this.deps.reloj.ahora());
    if (!b) throw new ErrorNoEncontrado("El barbero no existe");
    return b;
  }

  private aDto({ fotoRetrato, fotoCuerpo, ...b }: BarberoAdminLeido): BarberoAdminDto {
    return { ...b, fotoUrl: urlOpcional(this.deps.archivos, fotoRetrato), fotoCuerpoUrl: urlOpcional(this.deps.archivos, fotoCuerpo) };
  }
}
