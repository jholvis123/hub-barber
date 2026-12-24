import { describe, expect, it, vi } from "vitest";
import {
  BOTON_BAJA_REDES, RecordatorioRedes, TAREA_RECORDATORIO_REDES, type DependenciasRecordatorioRedes,
} from "../../../src/application/bot-whatsapp/casos/recordatorio-redes.js";
import { BOTONES_REDES } from "../../../src/application/bot-whatsapp/casos/plantillas-whatsapp.js";
import type { EnviadorMensajes } from "../../../src/application/bot-whatsapp/casos/enviador-mensajes.js";
import type { MensajeSaliente } from "../../../src/application/bot-whatsapp/mensajes/mensaje-saliente.js";
import type { BarberiaMensajeria } from "../../../src/application/bot-whatsapp/puertos/directorio-barberias.js";
import type { ConfigMensajeria } from "../../../src/application/bot-whatsapp/puertos/config-mensajeria.js";

// 1 de febrero, 10:30 en La Paz (UTC-4).
const DIA_UNO = new Date("2027-02-01T14:30:00Z");
const barberia: BarberiaMensajeria = {
  id: "b1", slug: "filo-barber", nombre: "Filo Barber", direccion: null, zonaHoraria: "America/La_Paz",
  phoneNumberId: "pn1", temaId: "nocturno", colorPrimario: "#2BB673",
};
const config: ConfigMensajeria = {
  urlFrontend: "https://web.example", horasRecordatorio: 2,
  plantillas: { idioma: "es", confirmacion: null, recordatorio: null, cancelacion: null, equipo: null, cierreCaja: null, sellos: null, redes: "redes_mes" },
};
const redes = { instagram: "@filo", tiktok: "filo", facebook: null };
const png = new Uint8Array([137, 80, 78, 71]);

function armar(cambios: Partial<{ ahora: Date; ficha: object; config: ConfigMensajeria; reclamar: (tel: string) => boolean; enviar: (tel: string) => boolean }> = {}) {
  const enviados: { telefono: string; mensaje: MensajeSaliente }[] = [];
  const encolar = vi.fn(async () => {});
  const candidatos = vi.fn(async () => [{ telefono: "+59170000001", nombre: "Juan Pérez" }, { telefono: "+59170000002", nombre: null }]);
  const reclamar = vi.fn(async (_b: string, tel: string) => cambios.reclamar?.(tel) ?? true);
  const liberar = vi.fn(async () => {});
  const darDeBaja = vi.fn(async () => true);
  const renderizarRedes = vi.fn(async () => png);
  const d: DependenciasRecordatorioRedes = {
    barberias: async () => ["b1"],
    directorio: { porId: async () => barberia },
    fichas: { leer: async () => ({ barberiaId: "b1", nombre: "Filo Barber", direccion: null, referencias: null, ubicacion: false,
      ficha: cambios.ficha ?? { redes, recordatorioRedes: true } }) },
    clientes: { candidatos, contar: async () => ({ destinatarios: 7, bajas: 2 }) },
    invitaciones: { reclamar, liberar, darDeBaja },
    enviador: { enviar: vi.fn(async (_b: BarberiaMensajeria, telefono: string, mensaje: MensajeSaliente) => {
      enviados.push({ telefono, mensaje });
      return cambios.enviar?.(telefono) ?? true;
    }) } as unknown as EnviadorMensajes,
    tarjeta: { renderizarRedes },
    cola: { encolar, procesar: async () => {} },
    reloj: { ahora: () => cambios.ahora ?? DIA_UNO },
    config: cambios.config ?? config,
  };
  return { caso: new RecordatorioRedes(d), enviados, encolar, candidatos, reclamar, liberar, darDeBaja, renderizarRedes };
}

describe("recordatorio mensual de redes", () => {
  it("el día 1 desde las 10:00 locales encola un envío por barbería y mes", async () => {
    const { caso, encolar } = armar();
    expect(await caso.revisar()).toBe(1);
    expect(encolar).toHaveBeenCalledWith(TAREA_RECORDATORIO_REDES, { barberiaId: "b1", mes: "2027-02" }, { claveUnica: "redes-mes:b1:2027-02" });
  });

  it("no encola antes de las 10:00, otro día, sin la plantilla, apagado o sin redes", async () => {
    expect(await armar({ ahora: new Date("2027-02-01T13:30:00Z") }).caso.revisar()).toBe(0);
    expect(await armar({ ahora: new Date("2027-02-02T14:30:00Z") }).caso.revisar()).toBe(0);
    expect(await armar({ config: { ...config, plantillas: { ...config.plantillas, redes: null } } }).caso.revisar()).toBe(0);
    expect(await armar({ ficha: { redes } }).caso.revisar()).toBe(0);
    expect(await armar({ ficha: { redes: {}, recordatorioRedes: true } }).caso.revisar()).toBe(0);
  });

  it("envía la plantilla con la tarjeta de la barbería, el nombre y los tres botones", async () => {
    const { caso, enviados, candidatos, renderizarRedes } = armar();
    expect(await caso.enviarMes({ barberiaId: "b1", mes: "2027-02" })).toBe(2);
    expect(renderizarRedes).toHaveBeenCalledOnce();
    expect(renderizarRedes).toHaveBeenCalledWith({ nombreBarberia: "Filo Barber", colorPrimario: "#2BB673", redes: ["instagram", "tiktok"] });
    // Sin cita desde el 1 de enero local (04:00Z) y nada de redes en los últimos 25 días.
    expect(candidatos).toHaveBeenCalledWith("b1", {
      sinCitaDesde: new Date("2027-01-01T04:00:00Z"), invitadoAntesDe: new Date(DIA_UNO.getTime() - 25 * 86_400_000),
    });
    expect(enviados[0]).toEqual({ telefono: "+59170000001", mensaje: {
      tipo: "plantilla", nombre: "redes_mes", idioma: "es", imagen: png, parametros: ["Juan", "Filo Barber"],
      botones: [{ tipo: "url", sufijo: "filo-barber/redes" }, { tipo: "url", sufijo: "filo-barber" }, { tipo: "respuesta", id: BOTON_BAJA_REDES }],
    } });
    expect(enviados[1]!.mensaje).toMatchObject({ parametros: ["de nuevo", "Filo Barber"] });
    // Los botones del envío van en el mismo orden que los de la plantilla que se manda a Meta.
    expect(BOTONES_REDES.map((b) => b.tipo)).toEqual(["url", "url", "respuesta"]);
  });

  it("no repite a quien ya se reclamó y libera a quien no se le pudo enviar", async () => {
    const { caso, enviados, liberar } = armar({ reclamar: (tel) => tel !== "+59170000001", enviar: () => false });
    expect(await caso.enviarMes({ barberiaId: "b1", mes: "2027-02" })).toBe(0);
    expect(enviados.map((e) => e.telefono)).toEqual(["+59170000002"]);
    expect(liberar).toHaveBeenCalledWith("b1", "+59170000002", DIA_UNO);
  });

  it("una tarea vieja no envía fuera de su día", async () => {
    const { caso, enviados } = armar({ ahora: new Date("2027-02-03T14:30:00Z") });
    expect(await caso.enviarMes({ barberiaId: "b1", mes: "2027-02" })).toBe(0);
    expect(await armar().caso.enviarMes({ barberiaId: "b1", mes: "2027-01" })).toBe(0);
    expect(enviados).toEqual([]);
  });

  it("«No recibir más» anota la baja y lo confirma", async () => {
    const { caso, darDeBaja } = armar();
    expect(await caso.darDeBaja(barberia, "+59170000001")).toMatchObject({ tipo: "texto", texto: expect.stringContaining("no te enviaremos más") });
    expect(darDeBaja).toHaveBeenCalledWith("b1", "+59170000001", DIA_UNO);
  });

  it("resumen para el panel con el próximo envío", async () => {
    expect(await armar({ ahora: new Date("2027-02-15T18:00:00Z") }).caso.resumen("b1")).toEqual({
      activo: true, plantillaLista: true, conRedes: true, destinatarios: 7, bajas: 2, proximoEnvio: "2027-03-01T14:00:00.000Z",
    });
    expect((await armar({ ahora: new Date("2027-12-20T18:00:00Z") }).caso.resumen("b1"))?.proximoEnvio).toBe("2028-01-01T14:00:00.000Z");
  });
});
