import type { Actor } from "../../../compartido/contratos/actor.js";
import type { AlmacenArchivos } from "../../../compartido/contratos/almacen-archivos.js";
import type { GeneradorId } from "../../../compartido/contratos/generador-id.js";
import type { RegistroAuditoria } from "../../../compartido/contratos/registro-auditoria.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../compartido/reglas/error-dominio.js";
import type { OptimizadorImagenes } from "../../barberos/contratos/optimizador-imagenes.js";
import type { RepositorioBarberiasAdmin } from "../contratos/repositorio-barberias-admin.js";
import { BYTES_MAX_FOTO_ENTRADA, MEDIDAS_FOTO_ENTRADA } from "../reglas/ubicacion.js";

interface Dependencias {
  repositorio: Pick<RepositorioBarberiasAdmin, "fotoEntrada" | "guardarFotoEntrada">;
  optimizador: OptimizadorImagenes;
  archivos: AlmacenArchivos;
  ids: GeneradorId;
  auditoria: RegistroAuditoria;
}

/** Foto de la entrada: el cliente la ve en "Cómo llegar" para reconocer el local. */
export class FotoEntrada {
  constructor(private readonly deps: Dependencias) {}

  async subir(actor: Actor, barberiaId: string, datos: Uint8Array): Promise<void> {
    const { repositorio, optimizador, archivos, ids, auditoria } = this.deps;
    if (datos.byteLength === 0) throw new ErrorValidacion("La foto está vacía");
    if (datos.byteLength > BYTES_MAX_FOTO_ENTRADA) throw new ErrorValidacion("La foto pesa más de 10 MB");

    const anterior = await repositorio.fotoEntrada(barberiaId);
    if (anterior === undefined) throw new ErrorNoEncontrado("La barbería no existe");

    const imagen = await optimizador.optimizar(datos, MEDIDAS_FOTO_ENTRADA);
    const version = ids.nuevo().replace(/-/g, "").slice(0, 8);
    const clave = `barberias/${barberiaId}/entrada-${version}.${imagen.extension}`;
    await archivos.guardar(clave, imagen.datos);
    await repositorio.guardarFotoEntrada(barberiaId, clave);
    if (anterior) await archivos.eliminar(anterior);

    await auditoria.registrar(actor, {
      accion: "barberia.foto-entrada",
      entidad: "barberia",
      entidadId: barberiaId,
      barberiaId,
      detalles: { clave, ancho: imagen.ancho, alto: imagen.alto },
    });
  }

  async quitar(actor: Actor, barberiaId: string): Promise<void> {
    const { repositorio, archivos, auditoria } = this.deps;
    const anterior = await repositorio.fotoEntrada(barberiaId);
    if (anterior === undefined) throw new ErrorNoEncontrado("La barbería no existe");
    if (!anterior) return;
    await repositorio.guardarFotoEntrada(barberiaId, null);
    await archivos.eliminar(anterior);
    await auditoria.registrar(actor, { accion: "barberia.foto-entrada", entidad: "barberia", entidadId: barberiaId, barberiaId, detalles: { clave: null } });
  }
}
