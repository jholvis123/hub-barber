import type { Actor } from "../../../compartido/contratos/actor.js";
import type { AlmacenArchivos } from "../../../compartido/contratos/almacen-archivos.js";
import type { GeneradorId } from "../../../compartido/contratos/generador-id.js";
import type { RegistroAuditoria } from "../../../compartido/contratos/registro-auditoria.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../compartido/reglas/error-dominio.js";
import type { OptimizadorImagenes } from "../../barberos/contratos/optimizador-imagenes.js";
import type { ProcesadorVideo } from "../contratos/procesador-video.js";
import type { RepositorioMediaServicio } from "../contratos/repositorio-media-servicio.js";
import {
  BYTES_MAX_FOTO_SERVICIO,
  BYTES_MAX_VIDEO_SERVICIO,
  type MediaGuardada,
  MEDIDAS_MEDIA,
  SEGUNDOS_VIDEO,
  type TipoMedia,
} from "../reglas/media-servicio.js";

export interface NuevaMedia {
  barberiaId: string;
  servicioId: string;
  tipo: TipoMedia;
  datos: Uint8Array;
  /** Solo video: segundo desde el que se toman los 5 s. */
  inicioSeg?: number;
}

/** Sube o quita la foto o el video de un servicio. */
export class MediaServicio {
  constructor(
    private readonly deps: {
      repositorio: RepositorioMediaServicio;
      optimizador: OptimizadorImagenes;
      video: ProcesadorVideo;
      archivos: AlmacenArchivos;
      ids: GeneradorId;
      auditoria: RegistroAuditoria;
    },
  ) {}

  async subir(actor: Actor, entrada: NuevaMedia): Promise<void> {
    const { repositorio, optimizador, video, archivos, ids, auditoria } = this.deps;
    const limite = entrada.tipo === "foto" ? BYTES_MAX_FOTO_SERVICIO : BYTES_MAX_VIDEO_SERVICIO;
    if (entrada.datos.byteLength === 0) throw new ErrorValidacion("El archivo está vacío");
    if (entrada.datos.byteLength > limite) throw new ErrorValidacion(`El archivo pesa más de ${limite / 1024 / 1024} MB`);
    const anterior = await this.actual(entrada.barberiaId, entrada.servicioId);

    const base = `barberias/${entrada.barberiaId}/servicios/${entrada.servicioId}/${entrada.tipo}-${ids.nuevo().replace(/-/g, "").slice(0, 8)}`;
    let nueva: MediaGuardada;
    if (entrada.tipo === "foto") {
      const imagen = await optimizador.optimizar(entrada.datos, MEDIDAS_MEDIA);
      nueva = { tipo: "foto", clave: `${base}.${imagen.extension}`, portada: null };
      await archivos.guardar(nueva.clave, imagen.datos);
    } else {
      const inicio = entrada.inicioSeg ?? 0;
      if (!Number.isFinite(inicio) || inicio < 0) throw new ErrorValidacion("El inicio del video no es válido");
      const recorte = await video.recortar(entrada.datos, inicio, SEGUNDOS_VIDEO);
      nueva = { tipo: "video", clave: `${base}.mp4`, portada: `${base}-portada.webp` };
      await archivos.guardar(nueva.clave, recorte.video);
      await archivos.guardar(nueva.portada!, recorte.portada);
    }

    await repositorio.guardar(entrada.servicioId, nueva);
    await this.borrar(anterior);
    await auditoria.registrar(actor, {
      accion: "servicio.media",
      entidad: "servicio",
      entidadId: entrada.servicioId,
      barberiaId: entrada.barberiaId,
      detalles: { tipo: nueva.tipo, clave: nueva.clave },
    });
  }

  async quitar(actor: Actor, barberiaId: string, servicioId: string): Promise<void> {
    const anterior = await this.actual(barberiaId, servicioId);
    if (!anterior) return;
    await this.deps.repositorio.guardar(servicioId, null);
    await this.borrar(anterior);
    await this.deps.auditoria.registrar(actor, { accion: "servicio.media-quitar", entidad: "servicio", entidadId: servicioId, barberiaId });
  }

  private async actual(barberiaId: string, servicioId: string) {
    const media = await this.deps.repositorio.obtener(barberiaId, servicioId);
    if (media === undefined) throw new ErrorNoEncontrado("El servicio no existe");
    return media;
  }

  private async borrar(media: MediaGuardada | null) {
    if (!media) return;
    await this.deps.archivos.eliminar(media.clave);
    if (media.portada) await this.deps.archivos.eliminar(media.portada);
  }
}
