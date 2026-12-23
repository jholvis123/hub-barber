import type { Actor } from "../../compartido/seguridad/actor.js";
import type { AlmacenArchivos } from "../../compartido/puertos/almacen-archivos.js";
import type { GeneradorId } from "../../compartido/puertos/generador-id.js";
import type { RegistroAuditoria } from "../../compartido/puertos/registro-auditoria.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../domain/compartido/error-dominio.js";
import { BYTES_MAX_FOTO_ORIGINAL } from "../../../domain/barberos/tipo-foto.js";
import { MAX_TRABAJOS_BARBERO, MEDIDAS_TRABAJO, normalizarTituloTrabajo } from "../../../domain/barberos/trabajo-barbero.js";
import type { OptimizadorImagenes } from "../puertos/optimizador-imagenes.js";
import type { RepositorioTrabajosBarbero } from "../puertos/repositorio-trabajos-barbero.js";

export interface TrabajoDto {
  id: string;
  url: string;
  titulo: string | null;
}

/** Portafolio de un barbero o estilista: subir, ordenar y quitar fotos de sus trabajos. */
export class TrabajosBarbero {
  constructor(
    private readonly deps: {
      repositorio: RepositorioTrabajosBarbero;
      optimizador: OptimizadorImagenes;
      archivos: AlmacenArchivos;
      ids: GeneradorId;
      auditoria: RegistroAuditoria;
    },
  ) {}

  async listar(barberiaId: string, barberoId: string): Promise<TrabajoDto[]> {
    await this.exigirBarbero(barberiaId, barberoId);
    return this.dto(barberoId);
  }

  async subir(actor: Actor, barberiaId: string, barberoId: string, datos: Uint8Array, titulo?: string | null): Promise<TrabajoDto[]> {
    const { repositorio, optimizador, archivos, ids, auditoria } = this.deps;
    await this.exigirBarbero(barberiaId, barberoId);
    if (datos.byteLength === 0) throw new ErrorValidacion("La foto está vacía");
    if (datos.byteLength > BYTES_MAX_FOTO_ORIGINAL) throw new ErrorValidacion("La foto pesa más de 10 MB");
    const tituloLimpio = normalizarTituloTrabajo(titulo);

    const actuales = await repositorio.listar(barberoId);
    if (actuales.length >= MAX_TRABAJOS_BARBERO) {
      throw new ErrorValidacion(`Puedes mostrar hasta ${MAX_TRABAJOS_BARBERO} trabajos: quita uno para subir otro`);
    }

    const imagen = await optimizador.optimizar(datos, MEDIDAS_TRABAJO);
    const id = ids.nuevo();
    const clave = `barberias/${barberiaId}/barberos/${barberoId}/trabajos/${id.replace(/-/g, "").slice(0, 12)}.${imagen.extension}`;
    await archivos.guardar(clave, imagen.datos);
    const orden = actuales.reduce((max, t) => Math.max(max, t.orden), -1) + 1;
    await repositorio.agregar(barberoId, { id, imagen: clave, titulo: tituloLimpio, orden });

    await auditoria.registrar(actor, {
      accion: "barbero.trabajo-subir",
      entidad: "barbero",
      entidadId: barberoId,
      barberiaId,
      detalles: { trabajoId: id, clave, ancho: imagen.ancho, alto: imagen.alto },
    });
    return this.dto(barberoId);
  }

  async quitar(actor: Actor, barberiaId: string, barberoId: string, trabajoId: string): Promise<TrabajoDto[]> {
    await this.exigirBarbero(barberiaId, barberoId);
    const quitado = await this.deps.repositorio.quitar(barberoId, trabajoId);
    if (!quitado) throw new ErrorNoEncontrado("Ese trabajo ya no existe");
    await this.deps.archivos.eliminar(quitado.imagen);
    await this.deps.auditoria.registrar(actor, {
      accion: "barbero.trabajo-quitar",
      entidad: "barbero",
      entidadId: barberoId,
      barberiaId,
      detalles: { trabajoId },
    });
    return this.dto(barberoId);
  }

  async ordenar(actor: Actor, barberiaId: string, barberoId: string, ids: string[]): Promise<TrabajoDto[]> {
    await this.exigirBarbero(barberiaId, barberoId);
    const actuales = await this.deps.repositorio.listar(barberoId);
    const conocidos = new Set(actuales.map((t) => t.id));
    if (ids.length !== conocidos.size || new Set(ids).size !== ids.length || ids.some((id) => !conocidos.has(id))) {
      throw new ErrorValidacion("El orden debe incluir cada trabajo una sola vez");
    }
    await this.deps.repositorio.ordenar(barberoId, ids);
    await this.deps.auditoria.registrar(actor, { accion: "barbero.trabajo-ordenar", entidad: "barbero", entidadId: barberoId, barberiaId, detalles: {} });
    return this.dto(barberoId);
  }

  private async exigirBarbero(barberiaId: string, barberoId: string): Promise<void> {
    if (!(await this.deps.repositorio.existeBarbero(barberiaId, barberoId))) throw new ErrorNoEncontrado("El barbero no existe");
  }

  private async dto(barberoId: string): Promise<TrabajoDto[]> {
    const trabajos = await this.deps.repositorio.listar(barberoId);
    return trabajos.map((t) => ({ id: t.id, url: this.deps.archivos.urlPublica(t.imagen), titulo: t.titulo }));
  }
}
