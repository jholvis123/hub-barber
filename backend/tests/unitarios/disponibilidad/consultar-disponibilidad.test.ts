import { describe, expect, it } from "vitest";
import type { Reloj } from "../../../src/compartido/aplicacion/puertos/reloj.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../src/compartido/dominio/errores/error-dominio.js";
import { ConsultarDisponibilidad } from "../../../src/modulos/disponibilidad/aplicacion/casos-uso/consultar-disponibilidad.js";
import type {
  ContextoDisponibilidad,
  FranjaGuardada,
  FuenteDatosDisponibilidad,
  TramoOcupado,
} from "../../../src/modulos/disponibilidad/aplicacion/puertos/fuente-datos-disponibilidad.js";

class FuenteEnMemoria implements FuenteDatosDisponibilidad {
  consultasOcupados: { desde: Date; hasta: Date }[] = [];
  constructor(
    private contexto: ContextoDisponibilidad | null,
    private franjasPorDia: Record<number, FranjaGuardada[]>,
    private ocupados: TramoOcupado[] = [],
  ) {}
  async obtenerContexto() { return this.contexto; }
  async obtenerFranjas(_barberoId: string, dia: number) { return this.franjasPorDia[dia] ?? []; }
  async obtenerOcupados(_barberoId: string, desde: Date, hasta: Date) {
    this.consultasOcupados.push({ desde, hasta });
    return this.ocupados;
  }
}

const relojFijo = (iso: string): Reloj => ({ ahora: () => new Date(iso) });
const consulta = { barberiaId: "b1", barberoId: "br1", servicioId: "s1", fecha: "2026-12-03" }; // jueves
const contexto: ContextoDisponibilidad = { zonaHoraria: "America/La_Paz", duracionMin: 30 };

describe("ConsultarDisponibilidad", () => {
  it("devuelve los horarios del día con hora local y estado", async () => {
    const fuente = new FuenteEnMemoria(contexto, { 4: [{ inicioMin: 540, finMin: 630 }] }, [
      { inicio: new Date("2026-12-03T13:30:00.000Z"), fin: new Date("2026-12-03T14:00:00.000Z") }, // 09:30 local
    ]);
    const casoUso = new ConsultarDisponibilidad(fuente, relojFijo("2026-12-01T12:00:00.000Z"));

    const r = await casoUso.ejecutar(consulta);

    expect(r.zonaHoraria).toBe("America/La_Paz");
    expect(r.horarios).toEqual([
      { inicio: "2026-12-03T13:00:00.000Z", fin: "2026-12-03T13:30:00.000Z", hora: "09:00", disponible: true },
      { inicio: "2026-12-03T13:30:00.000Z", fin: "2026-12-03T14:00:00.000Z", hora: "09:30", disponible: false },
      { inicio: "2026-12-03T14:00:00.000Z", fin: "2026-12-03T14:30:00.000Z", hora: "10:00", disponible: true },
    ]);
  });

  it("consulta lo ocupado del día local completo (medianoche a medianoche en La Paz)", async () => {
    const fuente = new FuenteEnMemoria(contexto, {});
    await new ConsultarDisponibilidad(fuente, relojFijo("2026-12-01T12:00:00.000Z")).ejecutar(consulta);
    expect(fuente.consultasOcupados[0]?.desde.toISOString()).toBe("2026-12-03T04:00:00.000Z");
    expect(fuente.consultasOcupados[0]?.hasta.toISOString()).toBe("2026-12-04T04:00:00.000Z");
  });

  it("usa intervalo y anticipación de la barbería si los define", async () => {
    const fuente = new FuenteEnMemoria(
      { ...contexto, intervaloMin: 15, anticipacionMinimaMin: 0 },
      { 4: [{ inicioMin: 540, finMin: 600 }] },
    );
    const r = await new ConsultarDisponibilidad(fuente, relojFijo("2026-12-01T12:00:00.000Z")).ejecutar(consulta);
    expect(r.horarios.map((x) => x.hora)).toEqual(["09:00", "09:15", "09:30"]);
  });

  it("falla con NO_ENCONTRADO si el barbero/servicio no es de la barbería", async () => {
    const casoUso = new ConsultarDisponibilidad(new FuenteEnMemoria(null, {}), relojFijo("2026-12-01T12:00:00.000Z"));
    await expect(casoUso.ejecutar(consulta)).rejects.toBeInstanceOf(ErrorNoEncontrado);
  });

  it("valida la fecha antes de consultar datos", async () => {
    const casoUso = new ConsultarDisponibilidad(new FuenteEnMemoria(contexto, {}), relojFijo("2026-12-01T12:00:00.000Z"));
    await expect(casoUso.ejecutar({ ...consulta, fecha: "2026-13-01" })).rejects.toBeInstanceOf(ErrorValidacion);
  });
});
