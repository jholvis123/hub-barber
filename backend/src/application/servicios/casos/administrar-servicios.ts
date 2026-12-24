import type { Actor } from "../../compartido/seguridad/actor.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { AlmacenArchivos } from "../../compartido/puertos/almacen-archivos.js";
import type { AdministrarReglas } from "../../barberias/casos/administrar-reglas.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { validarOrden } from "../../../domain/compartido/orden.js";
import { Dinero } from "../../../domain/compartido/dinero.js";
import {
  precioACentavos,
  validarComisionServicio,
  validarDescripcionServicio,
  validarDuracion,
  validarNombreServicio,
} from "../../../domain/servicios/reglas-servicio.js";
import { aMediaDto } from "../dto/media-servicio.dto.js";
import type { EliminacionDto } from "../../compartido/dto/resultado-eliminacion.js";
import type { CambiosServicio, DatosServicio, ServicioAdminDto } from "../dto/servicio-admin.dto.js";
import type { FilaServicio, RepositorioServiciosAdmin, ServicioAdminLeido } from "../puertos/repositorio-servicios-admin.js";

/** Catálogo de servicios de una barbería. */
export class AdministrarServicios {
  constructor(
    private readonly repositorio: RepositorioServiciosAdmin,
    private readonly auditoria: RegistroAuditoria,
    private readonly archivos: AlmacenArchivos,
    private readonly reglas: Pick<AdministrarReglas, "obtener" | "exigir">,
  ) {}

  async listar(barberiaId: string): Promise<ServicioAdminDto[]> {
    const { moneda } = await this.barberia(barberiaId);
    return (await this.repositorio.listar(barberiaId)).map((s) => this.aDto(s, moneda));
  }

  async crear(actor: Actor, barberiaId: string, datos: DatosServicio): Promise<ServicioAdminDto> {
    const { moneda } = await this.barberia(barberiaId);
    const comision = validarComisionServicio(datos.comisionPorcentaje ?? null);
    if (comision !== null) await this.exigirComision(actor, barberiaId);
    else if ((await this.reglas.obtener(barberiaId)).pagos.modalidades.comisionServicio) {
      throw new ErrorValidacion("Pon el % de comisión del barbero en este servicio");
    }
    const fila: FilaServicio = {
      nombre: validarNombreServicio(datos.nombre),
      descripcion: validarDescripcionServicio(datos.descripcion),
      precioCentavos: precioACentavos(datos.precio),
      duracionMin: validarDuracion(datos.duracionMin),
      comisionPorcentaje: comision,
      activo: true,
    };
    const id = await this.repositorio.crear(barberiaId, fila, datos.asignarATodos ?? true);
    await this.auditoria.registrar(actor, { accion: "servicio.crear", entidad: "servicio", entidadId: id, barberiaId, detalles: { ...fila } });
    return this.aDto(await this.uno(barberiaId, id), moneda);
  }

  async actualizar(actor: Actor, barberiaId: string, servicioId: string, cambios: CambiosServicio): Promise<ServicioAdminDto> {
    const { moneda } = await this.barberia(barberiaId);
    const actual = await this.uno(barberiaId, servicioId);
    const fila: Partial<FilaServicio> = {};
    if (cambios.comisionPorcentaje !== undefined) {
      const comision = validarComisionServicio(cambios.comisionPorcentaje);
      if (comision === null && (await this.reglas.obtener(barberiaId)).pagos.modalidades.comisionServicio) {
        throw new ErrorValidacion("Pon el % de comisión del barbero en este servicio");
      }
      // Rige desde el próximo cobro: lo ya cobrado tiene su comisión congelada.
      if (comision !== actual.comisionPorcentaje) {
        await this.exigirComision(actor, barberiaId);
        fila.comisionPorcentaje = comision;
      }
    }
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

  /** Sin citas se borra; con citas se archiva: sale del panel, la web y el bot, y las citas pasadas lo siguen nombrando. */
  async eliminar(actor: Actor, barberiaId: string, servicioId: string): Promise<EliminacionDto> {
    const hecho = await this.repositorio.eliminar(barberiaId, servicioId);
    if (!hecho) throw new ErrorNoEncontrado("El servicio no existe");
    await this.auditoria.registrar(actor, {
      accion: "servicio.eliminar", entidad: "servicio", entidadId: servicioId, barberiaId, detalles: { resultado: hecho.resultado },
    });
    const carpeta = `barberias/${barberiaId}/`;
    await Promise.allSettled(hecho.claves.filter((c) => c.startsWith(carpeta)).map((c) => this.archivos.eliminar(c)));
    return { resultado: hecho.resultado };
  }

  /** Poner o cambiar el % de un servicio es parte del pago al equipo: mismo permiso que los acuerdos. */
  private async exigirComision(actor: Actor, barberiaId: string): Promise<void> {
    if (actor.rol) await this.reglas.exigir(barberiaId, actor.rol, "cambiarAcuerdos");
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
