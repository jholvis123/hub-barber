import type { Actor } from "../../../../compartido/aplicacion/dto/actor.js";
import type { RegistroAuditoria } from "../../../../compartido/aplicacion/puertos/registro-auditoria.js";
import type { AlmacenArchivos } from "../../../../compartido/aplicacion/puertos/almacen-archivos.js";
import type { GeneradorId } from "../../../../compartido/aplicacion/puertos/generador-id.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../../compartido/dominio/errores/error-dominio.js";
import { BYTES_MAX_FOTO_ORIGINAL, MEDIDAS_FOTO, type TipoFoto } from "../../dominio/objetos-valor/tipo-foto.js";
import type { OptimizadorImagenes } from "../puertos/optimizador-imagenes.js";
import type { RepositorioFotosBarbero } from "../puertos/repositorio-fotos-barbero.js";

export interface NuevaFotoBarbero {
  barberiaId: string;
  barberoId: string;
  tipo: TipoFoto;
  datos: Uint8Array;
}

/**
 * Optimiza la foto, la guarda en el almacén y anota su clave en el barbero.
 * Cada versión tiene un nombre nuevo (se puede cachear para siempre) y la anterior se borra.
 * Lo usa la semilla; el futuro panel de la barbería lo usará al subir fotos.
 */
export class ActualizarFotoBarbero {
  constructor(
    private readonly deps: {
      fotos: RepositorioFotosBarbero;
      optimizador: OptimizadorImagenes;
      archivos: AlmacenArchivos;
      ids: GeneradorId;
      /** Opcional: la semilla no audita. */
      auditoria?: RegistroAuditoria;
    },
  ) {}

  async ejecutar(entrada: NuevaFotoBarbero, actor: Actor | null = null): Promise<{ clave: string; url: string }> {
    const { fotos, optimizador, archivos, ids, auditoria } = this.deps;
    if (entrada.datos.byteLength === 0) throw new ErrorValidacion("La foto está vacía");
    if (entrada.datos.byteLength > BYTES_MAX_FOTO_ORIGINAL) throw new ErrorValidacion("La foto pesa más de 10 MB");

    const actuales = await fotos.obtener(entrada.barberiaId, entrada.barberoId);
    if (!actuales) throw new ErrorNoEncontrado("El barbero no existe");

    const imagen = await optimizador.optimizar(entrada.datos, MEDIDAS_FOTO[entrada.tipo]);
    const version = ids.nuevo().replace(/-/g, "").slice(0, 8);
    const clave = `barberias/${entrada.barberiaId}/barberos/${entrada.barberoId}/${entrada.tipo}-${version}.${imagen.extension}`;

    await archivos.guardar(clave, imagen.datos);
    await fotos.guardar(entrada.barberoId, entrada.tipo, clave);

    const anterior = actuales[entrada.tipo];
    if (anterior && anterior !== clave) await archivos.eliminar(anterior);

    await auditoria?.registrar(actor, {
      accion: "barbero.foto",
      entidad: "barbero",
      entidadId: entrada.barberoId,
      barberiaId: entrada.barberiaId,
      detalles: { tipo: entrada.tipo, clave, ancho: imagen.ancho, alto: imagen.alto },
    });
    return { clave, url: archivos.urlPublica(clave) };
  }
}
