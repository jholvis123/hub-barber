import type { Actor } from "../../../compartido/contratos/actor.js";
import type { RegistroAuditoria } from "../../../compartido/contratos/registro-auditoria.js";
import type { AlmacenArchivos } from "../../../compartido/contratos/almacen-archivos.js";
import { ErrorNoEncontrado } from "../../../compartido/reglas/error-dominio.js";
import { validarOrden } from "../../../compartido/reglas/orden.js";
import { Dinero } from "../../../compartido/reglas/dinero.js";
import {
  precioACentavos,
  validarDescripcionServicio,
  validarDuracion,
  validarNombreServicio,
} from "../reglas/reglas-servicio.js";
import { aMediaDto } from "../contratos/media-servicio.dto.js";
import type { CambiosServicio, DatosServicio, ServicioAdminDto } from "../contratos/servicio-admin.dto.js";
import type { FilaServicio, RepositorioServiciosAdmin, ServicioAdminLeido } from "../contratos/repositorio-servicios-admin.js";

/** Catálogo de servicios de una barbería. */
export class AdministrarServicios {
  constructor(
    private readonly repositorio: RepositorioServiciosAdmin,
    private readonly auditoria: RegistroAuditoria,
    private readonly archivos: AlmacenArchivos,
  ) {}

  async listar(barberiaId: string): Promise<ServicioAdminDto[]> {
    const { moneda } = await this.barberia(barberiaId);
    return (await this.repositorio.listar(barberiaId)).map((s) => this.aDto(s, moneda));
  }

  async crear(actor: Actor, barberiaId: string, datos: DatosServicio): Promise<ServicioAdminDto> {
    const { moneda } = await this.barberia(barberiaId);
    const fila: FilaServicio = {
      nombre: validarNombreServicio(datos.nombre),
      descripcion: validarDescripcionServicio(datos.descripcion),
      precioCentavos: precioACentavos(datos.precio),
      duracionMin: validarDuracion(datos.duracionMin),
      activo: true,
    };
    const id = await this.repositorio.crear(barberiaId, fila, datos.asignarATodos ?? true);
    await this.auditoria.registrar(actor, { accion: "servicio.crear", entidad: "servicio", entidadId: id, barberiaId, detalles: { ...fila } });
    return this.aDto(await this.uno(barberiaId, id), moneda);
  }

  async actualizar(actor: Actor, barberiaId: string, servicioId: string, cambios: CambiosServicio): Promise<ServicioAdminDto> {
    const { moneda } = await this.barberia(barberiaId);
    await this.uno(barberiaId, servicioId);
    const fila: Partial<FilaServicio> = {};
    if (cambios.nombre !== undefined) fila.nombre = validarNombreServicio(cambios.nombre);
    if (cambios.descripcion !== undefined) fila.descripcion = validarDescripcionServicio(cambios.descripcion);
    if (cambios.precio !== undefined) fila.precioCentavos = precioACentavos(cambios.precio);
    if (cambios.duracionMin !== undefined) fila.duracionMin = validarDuracion(cambios.duracionMin);
    if (cambios.activo !== undefined) fila.activo = cambios.activo;

    await this.repositorio.actualizar(barberiaId, servicioId, fila);
    await this.auditoria.registrar(actor, { accion: "servicio.actualizar", entidad: "servicio", entidadId: servicioId, barberiaId, detalles: { cambios: fila } });
    return this.aDto(await this.uno(barberiaId, servicioId), moneda);
  }

  async obtener(barberiaId: string, servicioId: string): Promise<ServicioAdminDto> {
    const { moneda } = await this.barberia(barberiaId);
    return this.aDto(await this.uno(barberiaId, servicioId), moneda);
  }

  async ordenar(actor: Actor, barberiaId: string, ids: string[]): Promise<ServicioAdminDto[]> {
    await this.barberia(barberiaId);
    validarOrden(ids, (await this.repositorio.listar(barberiaId)).map((s) => s.id));
    await this.repositorio.ordenar(barberiaId, ids);
    await this.auditoria.registrar(actor, { accion: "servicio.ordenar", entidad: "servicio", barberiaId, detalles: { ids } });
    return this.listar(barberiaId);
  }

  private async barberia(barberiaId: string) {
    const datos = await this.repositorio.datosBarberia(barberiaId);
    if (!datos) throw new ErrorNoEncontrado("La barbería no existe");
    return datos;
  }

  private async uno(barberiaId: string, servicioId: string) {
    const s = await this.repositorio.obtener(barberiaId, servicioId);
    if (!s) throw new ErrorNoEncontrado("El servicio no existe");
    return s;
  }

  private aDto(s: ServicioAdminLeido, moneda: string): ServicioAdminDto {
    return { ...s, precioTexto: Dinero.deCentavos(s.precioCentavos, moneda).formatear(), media: aMediaDto(s.media, this.archivos) };
  }
}
