import type { Actor } from "../../../../compartido/aplicacion/dto/actor.js";
import type { AlmacenArchivos } from "../../../../compartido/aplicacion/puertos/almacen-archivos.js";
import type { RegistroAuditoria } from "../../../../compartido/aplicacion/puertos/registro-auditoria.js";
import { ErrorNoEncontrado } from "../../../../compartido/dominio/errores/error-dominio.js";
import type { TipoFoto } from "../../dominio/objetos-valor/tipo-foto.js";
import type { RepositorioFotosBarbero } from "../puertos/repositorio-fotos-barbero.js";

/** Quita una foto: el barbero vuelve a mostrarse con sus iniciales (o con la otra foto, si la tiene). */
export class EliminarFotoBarbero {
  constructor(
    private readonly deps: { fotos: RepositorioFotosBarbero; archivos: AlmacenArchivos; auditoria: RegistroAuditoria },
  ) {}

  async ejecutar(actor: Actor, barberiaId: string, barberoId: string, tipo: TipoFoto): Promise<void> {
    const actuales = await this.deps.fotos.obtener(barberiaId, barberoId);
    if (!actuales) throw new ErrorNoEncontrado("El barbero no existe");
    const clave = actuales[tipo];
    if (!clave) return;
    await this.deps.fotos.guardar(barberoId, tipo, null);
    await this.deps.archivos.eliminar(clave);
    await this.deps.auditoria.registrar(actor, { accion: "barbero.foto-eliminar", entidad: "barbero", entidadId: barberoId, barberiaId, detalles: { tipo } });
  }
}
