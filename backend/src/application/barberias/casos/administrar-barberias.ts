import type { EliminacionDto } from "../../compartido/dto/resultado-eliminacion.js";
import type { Actor } from "../../compartido/seguridad/actor.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import type { Reloj } from "../../compartido/puertos/reloj.js";
import { ErrorConflicto, ErrorNoEncontrado, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { telefonoOpcional } from "../../../domain/compartido/telefono.js";
import { type AlmacenArchivos, urlOpcional } from "../../compartido/puertos/almacen-archivos.js";
import {
  pasosReserva,
  pideServicio,
  validarMarca,
  validarNombreBarberia,
  validarSlug,
  validarTema,
  validarZonaHoraria,
} from "../../../domain/barberias/configuracion-barberia.js";
import type { BarberiaAdminDto, CambiosBarberia, DatosBarberia } from "../dto/barberia-admin.dto.js";
import type { BarberiaAdminLeida, FilaBarberia, RepositorioBarberiasAdmin } from "../puertos/repositorio-barberias-admin.js";
import { validarUbicacion } from "../../../domain/barberias/ubicacion.js";

interface Dependencias {
  repositorio: RepositorioBarberiasAdmin;
  auditoria: RegistroAuditoria;
  reloj: Reloj;
  archivos: AlmacenArchivos;
  urlFrontend: string;
}

/** Alta, consulta y edición de barberías desde el panel. */
export class AdministrarBarberias {
  constructor(private readonly deps: Dependencias) {}

  async listar(): Promise<BarberiaAdminDto[]> {
    const filas = await this.deps.repositorio.listar(this.deps.reloj.ahora());
    return filas.map((f) => this.aDto(f));
  }

  async obtener(id: string): Promise<BarberiaAdminDto> {
    const fila = await this.deps.repositorio.obtener(id, this.deps.reloj.ahora());
    if (!fila) throw new ErrorNoEncontrado("La barbería no existe");
    return this.aDto(fila);
  }

  async crear(actor: Actor, datos: DatosBarberia): Promise<BarberiaAdminDto> {
    const fila: FilaBarberia = {
      slug: validarSlug(datos.slug),
      nombre: validarNombreBarberia(datos.nombre),
      direccion: textoOpcional(datos.direccion, 160),
      referencias: textoOpcional(datos.referencias, 300),
      ...columnasUbicacion(validarUbicacion(datos.ubicacion ?? null)),
      zonaHoraria: validarZonaHoraria(datos.zonaHoraria ?? "America/La_Paz"),
      temaId: validarTema(datos.temaId ?? "base"),
      marca: validarMarca(datos.marca ?? {}),
      pasosReserva: pasosReserva(datos.pedirServicio ?? true),
      estiloServicios: datos.estiloServicios ?? "desplegable",
      estiloBarberos: datos.estiloBarberos ?? "clasico",
      whatsappPhoneNumberId: textoOpcional(datos.whatsappPhoneNumberId, 40),
      whatsappNumero: telefonoOpcional(datos.whatsappNumero),
      whatsappDueno: telefonoOpcional(datos.whatsappDueno),
      // Nace inactiva: se activa cuando tenga barberos, servicios y horarios.
      activa: false,
    };
    await this.comprobarUnicos(fila);
    const id = await this.deps.repositorio.crear(fila);
    await this.deps.auditoria.registrar(actor, { accion: "barberia.crear", entidad: "barberia", entidadId: id, barberiaId: id, detalles: { slug: fila.slug, nombre: fila.nombre } });
    return this.obtener(id);
  }

  async actualizar(actor: Actor, id: string, cambios: CambiosBarberia): Promise<BarberiaAdminDto> {
    const actual = await this.deps.repositorio.obtener(id, this.deps.reloj.ahora());
    if (!actual) throw new ErrorNoEncontrado("La barbería no existe");

    const fila: Partial<FilaBarberia> = {};
    if (cambios.slug !== undefined) fila.slug = validarSlug(cambios.slug);
    if (cambios.nombre !== undefined) fila.nombre = validarNombreBarberia(cambios.nombre);
    if (cambios.direccion !== undefined) fila.direccion = textoOpcional(cambios.direccion, 160);
    if (cambios.referencias !== undefined) fila.referencias = textoOpcional(cambios.referencias, 300);
    if (cambios.ubicacion !== undefined) Object.assign(fila, columnasUbicacion(validarUbicacion(cambios.ubicacion)));
    if (cambios.zonaHoraria !== undefined) fila.zonaHoraria = validarZonaHoraria(cambios.zonaHoraria);
    if (cambios.temaId !== undefined) fila.temaId = validarTema(cambios.temaId);
    if (cambios.marca !== undefined) fila.marca = validarMarca({ ...actual.marca, ...cambios.marca });
    if (cambios.pedirServicio !== undefined) fila.pasosReserva = pasosReserva(cambios.pedirServicio);
    if (cambios.estiloServicios !== undefined) fila.estiloServicios = cambios.estiloServicios;
    if (cambios.estiloBarberos !== undefined) fila.estiloBarberos = cambios.estiloBarberos;
    if (cambios.whatsappPhoneNumberId !== undefined) fila.whatsappPhoneNumberId = textoOpcional(cambios.whatsappPhoneNumberId, 40);
    if (cambios.whatsappNumero !== undefined) fila.whatsappNumero = telefonoOpcional(cambios.whatsappNumero);
    if (cambios.whatsappDueno !== undefined) fila.whatsappDueno = telefonoOpcional(cambios.whatsappDueno);
    if (cambios.activa !== undefined) {
      if (cambios.activa && !actual.activa && (actual.totales.barberosActivos === 0 || actual.totales.serviciosActivos === 0)) {
        throw new ErrorValidacion("Para activarla necesita al menos un barbero y un servicio activos");
      }
      fila.activa = cambios.activa;
    }

    await this.comprobarUnicos(fila, id);
    await this.deps.repositorio.actualizar(id, fila);
    await this.deps.auditoria.registrar(actor, {
      accion: "barberia.actualizar",
      entidad: "barberia",
      entidadId: id,
      barberiaId: id,
      detalles: { cambios: fila },
    });
    return this.obtener(id);
  }

  /**
   * Pide el nombre exacto como confirmación. Sin historial se borra con todo; con historial se archiva
   * (deja de verse y su equipo pierde el acceso) y su caja, cobros y pagos se conservan.
   */
  async eliminar(actor: Actor, id: string, confirmacion: string): Promise<EliminacionDto> {
    const actual = await this.deps.repositorio.obtener(id, this.deps.reloj.ahora());
    if (!actual) throw new ErrorNoEncontrado("La barbería no existe");
    if (confirmacion.trim() !== actual.nombre.trim()) throw new ErrorValidacion("Escribe el nombre exacto de la barbería para eliminarla");
    const hecho = await this.deps.repositorio.eliminar(id);
    if (!hecho) throw new ErrorNoEncontrado("La barbería no existe");
    await this.deps.auditoria.registrar(actor, {
      accion: "barberia.eliminar", entidad: "barberia", entidadId: id, barberiaId: hecho.resultado === "archivado" ? id : null,
      detalles: { resultado: hecho.resultado, slug: actual.slug, nombre: actual.nombre },
    });
    const carpeta = `barberias/${id}/`;
    await Promise.allSettled(hecho.claves.filter((c) => c.startsWith(carpeta)).map((c) => this.deps.archivos.eliminar(c)));
    return { resultado: hecho.resultado };
  }

  private async comprobarUnicos(fila: Partial<FilaBarberia>, exceptoId?: string) {
    if (fila.slug && (await this.deps.repositorio.slugEnUso(fila.slug, exceptoId))) {
      throw new ErrorConflicto(`El enlace "${fila.slug}" ya lo usa otra barbería`);
    }
    if (fila.whatsappPhoneNumberId && (await this.deps.repositorio.numeroWhatsappEnUso(fila.whatsappPhoneNumberId, exceptoId))) {
      throw new ErrorConflicto("Ese número de WhatsApp ya está conectado a otra barbería");
    }
  }

  private aDto(f: BarberiaAdminLeida): BarberiaAdminDto {
    const { pasosReserva: pasos, creadoEn, fotoEntrada, ...resto } = f;
    return {
      ...resto,
      fotoEntradaUrl: urlOpcional(this.deps.archivos, fotoEntrada),
      pedirServicio: pideServicio(pasos),
      creadoEn: creadoEn.toISOString(),
      urlReserva: `${this.deps.urlFrontend.replace(/\/+$/, "")}/${f.slug}`,
    };
  }
}

function columnasUbicacion(u: { lat: number; lng: number } | null) {
  return { latitud: u?.lat ?? null, longitud: u?.lng ?? null };
}

function textoOpcional(valor: string | null | undefined, maximo: number): string | null {
  const texto = valor?.trim() ?? "";
  if (texto.length > maximo) throw new ErrorValidacion(`Texto demasiado largo (máximo ${maximo})`);
  return texto === "" ? null : texto;
}
