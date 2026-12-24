import { describe, expect, it, vi } from "vitest";
import { IaPorBarberia } from "../../../src/application/bot-whatsapp/casos/ia-por-barberia.js";
import { AJUSTES_IA, CREDENCIAL_VACIA, MODELOS_IA, type ConfiguracionIa, type ConfiguracionesIa } from "../../../src/application/bot-whatsapp/puertos/configuracion-ia.js";
import type { AdaptadorInterpretacion } from "../../../src/application/bot-whatsapp/puertos/interpretador-conversacion.js";

const aprobada: ConfiguracionIa = {
  ...AJUSTES_IA, ...CREDENCIAL_VACIA, version: 3, activa: true, proveedor: "groq", modelo: MODELOS_IA.groq,
  claveCifrada: "cifrada", verificada: true, datosReales: true, tono: "cercano",
};

function armar(cfg: ConfiguracionIa | null, respuesta: () => Promise<{ texto: string | null; tokens: { entrada: number; salida: number } | null }>,
  rechazoCupo: "cuota-dia" | null = null, permitirDatosReales = true) {
  const ejecutar = vi.fn(respuesta);
  const redactar = vi.fn(() => ({ tokensEstimados: 500, ejecutar }));
  const consumo = { reservarConMotivo: vi.fn(async () => rechazoCupo), cerrar: vi.fn(async () => {}) };
  const ia = new IaPorBarberia({ leer: async () => cfg } as unknown as ConfiguracionesIa, consumo, { ahora: () => new Date("2026-12-24T15:00:00Z") },
    { cifrar: () => "", descifrar: () => "clave-real" }, () => ({ preparar: () => null, redactar }) as AdaptadorInterpretacion,
    permitirDatosReales, { registrar: async () => {} });
  return { ia, redactar, ejecutar, consumo };
}
const pedido = { instruccion: "Escribe una frase.", datos: { cliente: "Ana" } };

describe("la IA de la barbería redacta textos breves", () => {
  it("usa la IA aprobada, le pasa el estilo y cuenta el consumo", async () => {
    const { ia, redactar, consumo } = armar(aprobada, async () => ({ texto: "¡Síguenos, Ana!", tokens: { entrada: 40, salida: 8 } }));
    expect(await ia.redactar("b1", pedido)).toBe("¡Síguenos, Ana!");
    expect(redactar).toHaveBeenCalledWith(expect.objectContaining({ datos: expect.objectContaining({ cliente: "Ana", estilo: expect.objectContaining({ tono: "cercano" }) }) }));
    expect(consumo.reservarConMotivo).toHaveBeenCalledWith(expect.objectContaining({ barberiaId: "b1", origen: "whatsapp", proveedor: "groq" }), expect.anything());
    expect(consumo.cerrar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ tokens: { entrada: 40, salida: 8 }, fallo: false }));
  });

  it("no llama al proveedor sin aprobación, sin IA activa o sin cupo", async () => {
    for (const caso of [armar({ ...aprobada, datosReales: false }, async () => ({ texto: "x", tokens: null })),
      armar({ ...aprobada, activa: false }, async () => ({ texto: "x", tokens: null })),
      armar(null, async () => ({ texto: "x", tokens: null })),
      armar(aprobada, async () => ({ texto: "x", tokens: null }), null, false),
      armar(aprobada, async () => ({ texto: "x", tokens: null }), "cuota-dia")]) {
      expect(await caso.ia.redactar("b1", pedido)).toBeNull();
      expect(caso.ejecutar).not.toHaveBeenCalled();
    }
  });

  it("si el proveedor falla devuelve null y registra el fallo", async () => {
    const { ia, consumo } = armar(aprobada, async () => { throw new Error("caída"); });
    expect(await ia.redactar("b1", pedido)).toBeNull();
    expect(consumo.cerrar).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ fallo: true }));
  });
});
