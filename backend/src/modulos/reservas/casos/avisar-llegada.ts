import type { Reloj } from "../../../compartido/contratos/reloj.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../compartido/reglas/error-dominio.js";
import type { RepositorioLlegadas } from "../contratos/repositorio-llegadas.js";
import { admiteAvisoLlegada, type EstadoLlegada, siguienteLlegada } from "../reglas/llegada.js";

/** El cliente avisa desde "Cómo llegar" que va en camino o que ya llegó; el panel lo muestra en la agenda. */
export class AvisarLlegada {
  constructor(
    private readonly llegadas: RepositorioLlegadas,
    private readonly reloj: Reloj,
  ) {}

  async ejecutar(barberiaId: string, reservaId: string, aviso: EstadoLlegada): Promise<{ llegada: EstadoLlegada }> {
    const actual = await this.llegadas.leer(barberiaId, reservaId);
    if (!actual) throw new ErrorNoEncontrado("La reserva no existe");
    if (!admiteAvisoLlegada(actual.estado)) throw new ErrorValidacion("Esta cita ya no está activa");

    const llegada = siguienteLlegada(actual.llegada, aviso);
    if (llegada !== actual.llegada) await this.llegadas.guardar(reservaId, llegada, this.reloj.ahora());
    return { llegada };
  }
}
