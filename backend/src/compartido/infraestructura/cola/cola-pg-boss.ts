import { createHash } from "node:crypto";
import type { Logger } from "pino";
import { PgBoss } from "pg-boss";
import type { ColaTareas, OpcionesTarea } from "../../aplicacion/puertos/cola-tareas.js";

/**
 * Cola sobre PostgreSQL (pg-boss): sin Redis ni servicios extra.
 * Guarda sus tablas en el esquema "cola", separado de las tablas de la app.
 */
export class ColaPgBoss implements ColaTareas {
  private readonly colasListas = new Map<string, Promise<void>>();

  private constructor(
    private readonly boss: PgBoss,
    private readonly logger: Logger,
  ) {}

  static async iniciar(urlBaseDatos: string, logger: Logger): Promise<ColaPgBoss> {
    const boss = new PgBoss({ connectionString: urlBaseDatos, schema: "cola" });
    boss.on("error", (error) => logger.error({ err: error }, "Error en la cola de tareas"));
    await boss.start();
    return new ColaPgBoss(boss, logger);
  }

  async encolar(nombre: string, datos: object, opciones: OpcionesTarea = {}): Promise<void> {
    await this.asegurarCola(nombre);
    await this.boss.send(nombre, datos, {
      startAfter: opciones.ejecutarEn,
      // pg-boss ignora un id repetido: así una misma tarea nunca se encola dos veces.
      id: opciones.claveUnica ? uuidDesdeClave(nombre, opciones.claveUnica) : undefined,
    });
  }

  async procesar<T>(nombre: string, manejador: (datos: T) => Promise<void>): Promise<void> {
    await this.asegurarCola(nombre);
    await this.boss.work<T>(nombre, async (trabajos) => {
      for (const trabajo of trabajos) {
        try {
          await manejador(trabajo.data);
        } catch (error) {
          this.logger.error({ err: error, tarea: nombre, id: trabajo.id }, "Tarea fallida; se reintentará");
          throw error;
        }
      }
    });
  }

  detener(): Promise<void> {
    return this.boss.stop({ graceful: true, timeout: 10_000 });
  }

  /** Crea la cola una sola vez por proceso (con reintentos exponenciales). */
  private asegurarCola(nombre: string): Promise<void> {
    let lista = this.colasListas.get(nombre);
    if (!lista) {
      lista = this.boss.createQueue(nombre, { retryLimit: 5, retryDelay: 30, retryBackoff: true });
      this.colasListas.set(nombre, lista);
    }
    return lista;
  }
}

/** UUID estable a partir de una clave de texto (mismo texto -> mismo UUID). */
function uuidDesdeClave(nombre: string, clave: string): string {
  const h = createHash("sha256").update(`${nombre}:${clave}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
