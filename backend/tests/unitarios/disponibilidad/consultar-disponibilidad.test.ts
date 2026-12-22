import { describe, expect, it, vi } from "vitest";
import type { Reloj } from "../../../src/application/compartido/puertos/reloj.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../src/domain/compartido/error-dominio.js";
import { ConsultarDisponibilidad } from "../../../src/application/disponibilidad/casos/consultar-disponibilidad.js";
import type {
  ContextoDisponibilidad,
  FranjaGuardada,
  FuenteDatosDisponibilidad,
  TramoOcupado,
} from "../../../src/application/disponibilidad/puertos/fuente-datos-disponibilidad.js";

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
  it("consulta siete días con una lectura de agenda y conserva bloqueos, calendario local y políticas", async () => {
    const franjas = [{ inicioMin: 540, finMin: 630 }];
    const fuente = new FuenteEnMemoria(contexto, { 4: franjas, 6: franjas }, [
      { inicio: new Date("2026-12-03T13:30:00Z"), fin: new Date("2026-12-03T14:00:00Z") },
    ]);
    const validaciones = vi.spyOn(fuente, "obtenerContexto");
    const semanales = vi.fn().mockResolvedValue([4, 6].flatMap((diaSemana) => franjas.map((f) => ({ ...f, diaSemana }))));
    const caso = new ConsultarDisponibilidad(Object.assign(fuente, { obtenerFranjasSemanales: semanales }), relojFijo("2026-12-01T12:00:00Z"));
    const parametros = { barberiaId: consulta.barberiaId, barberoId: consulta.barberoId, servicioId: consulta.servicioId,
      desde: "2026-12-03", hasta: "2026-12-09" };
    const rango = await caso.rango(parametros);
    expect(rango).toHaveLength(7);
    expect(validaciones).toHaveBeenCalledOnce();
    expect(semanales).toHaveBeenCalledOnce();
    expect(fuente.consultasOcupados).toEqual([{ desde: new Date("2026-12-03T04:00:00Z"), hasta: new Date("2026-12-10T04:00:00Z") }]);
    expect(rango[0]).toEqual(await caso.ejecutar(consulta));
    expect(rango[2]).toEqual(await caso.ejecutar({ ...consulta, fecha: "2026-12-05" }));
    expect(rango[1]?.horarios).toEqual([]); // sin atención el viernes
    await expect(caso.rango({ ...parametros, hasta: "2026-12-17" })).rejects.toBeInstanceOf(ErrorValidacion);
  });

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
