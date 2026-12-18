import { ErrorNoEncontrado } from "../../../compartido/reglas/error-dominio.js";
import type { ConsultasBarberia } from "../contratos/consultas-barberia.js";

/** Traduce el slug público (ej. "demo") al id interno. */
export class ResolverBarberia {
  constructor(private readonly consultas: ConsultasBarberia) {}

  async ejecutar(slug: string): Promise<string> {
    const id = await this.consultas.buscarIdPorSlug(slug);
    if (!id) throw new ErrorNoEncontrado(`No existe la barbería "${slug}"`);
    return id;
  }
}
