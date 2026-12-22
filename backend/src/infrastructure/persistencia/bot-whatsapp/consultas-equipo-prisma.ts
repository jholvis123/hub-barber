import type { ConsultaEquipo, EstadoConsulta, NuevaConsulta, RepositorioConsultas } from "../../../application/bot-whatsapp/puertos/consultas-equipo.js";
import type { BaseDatos } from "../prisma.js";

const esUnico = (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === "P2002";

/** Consultas de clientes que el bot pasó al dueño. */
export class ConsultasEquipoPrisma implements RepositorioConsultas {
  constructor(private readonly db: BaseDatos) {}

  async crear(datos: NuevaConsulta, ahora: Date): Promise<ConsultaEquipo> {
    // El número es correlativo por barbería; dos consultas a la vez pueden chocar y se reintenta.
    for (let intento = 0; ; intento++) {
      const ultima = await this.db.consultaEquipo.findFirst({ where: { barberiaId: datos.barberiaId }, orderBy: { numero: "desc" }, select: { numero: true } });
      try {
        return aConsulta(await this.db.consultaEquipo.create({ data: { ...datos, numero: (ultima?.numero ?? 0) + 1, creadaEn: ahora } }));
      } catch (error) {
        if (!esUnico(error) || intento >= 4) throw error;
      }
    }
  }

  async anotarAviso(id: string, waAviso: string): Promise<void> {
    await this.db.consultaEquipo.update({ where: { id }, data: { waAviso } });
  }

  async porId(barberiaId: string, id: string): Promise<ConsultaEquipo | null> {
    const fila = await this.db.consultaEquipo.findFirst({ where: { id, barberiaId } });
    return fila ? aConsulta(fila) : null;
  }

  async porAviso(barberiaId: string, waAviso: string): Promise<ConsultaEquipo | null> {
    const fila = await this.db.consultaEquipo.findFirst({ where: { barberiaId, waAviso } });
    return fila ? aConsulta(fila) : null;
  }

  abiertasDe(barberiaId: string, cliente: string, desde: Date): Promise<number> {
    return this.db.consultaEquipo.count({ where: { barberiaId, cliente, estado: "abierta", creadaEn: { gte: desde } } });
  }

  async cerrar(id: string, estado: Exclude<EstadoConsulta, "abierta">, respuesta: string | null, ahora: Date): Promise<boolean> {
    const { count } = await this.db.consultaEquipo.updateMany({ where: { id, estado: "abierta" }, data: { estado, respuesta, respondidaEn: ahora } });
    return count === 1;
  }

  async marcarDemora(id: string, ahora: Date): Promise<boolean> {
    const { count } = await this.db.consultaEquipo.updateMany({ where: { id, estado: "abierta", demoraAvisadaEn: null }, data: { demoraAvisadaEn: ahora } });
    return count === 1;
  }

  async borrar(id: string): Promise<void> {
    await this.db.consultaEquipo.deleteMany({ where: { id } });
  }
}

function aConsulta(f: Omit<ConsultaEquipo, "estado"> & { estado: string }): ConsultaEquipo {
  return { ...f, estado: f.estado as EstadoConsulta };
}
