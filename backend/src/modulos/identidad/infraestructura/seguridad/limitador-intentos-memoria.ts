import type { Reloj } from "../../../../compartido/aplicacion/puertos/reloj.js";
import type { LimitadorIntentos } from "../../aplicacion/puertos/limitador-intentos.js";

interface Registro {
  fallos: number;
  /** Los fallos se olvidan pasada esta hora. */
  hasta: number;
}

/**
 * En memoria: suficiente con un solo servidor. Si se usan varios, pasar a Postgres o Redis
 * implementando el mismo puerto.
 */
export class LimitadorIntentosMemoria implements LimitadorIntentos {
  private readonly registros = new Map<string, Registro>();

  constructor(
    private readonly reloj: Reloj,
    private readonly maximo: number,
    private readonly ventanaMs: number,
  ) {}

  segundosBloqueo(clave: string): number {
    const r = this.vigente(clave);
    if (!r || r.fallos < this.maximo) return 0;
    return Math.ceil((r.hasta - this.reloj.ahora().getTime()) / 1000);
  }

  registrarFallo(clave: string): void {
    const ahora = this.reloj.ahora().getTime();
    const r = this.vigente(clave) ?? { fallos: 0, hasta: 0 };
    this.registros.set(clave, { fallos: r.fallos + 1, hasta: ahora + this.ventanaMs });
    if (this.registros.size > 10_000) this.purgar(ahora);
  }

  limpiar(clave: string): void {
    this.registros.delete(clave);
  }

  private vigente(clave: string): Registro | null {
    const r = this.registros.get(clave);
    if (!r) return null;
    if (r.hasta <= this.reloj.ahora().getTime()) {
      this.registros.delete(clave);
      return null;
    }
    return r;
  }

  private purgar(ahora: number) {
    for (const [clave, r] of this.registros) if (r.hasta <= ahora) this.registros.delete(clave);
  }
}
