import { describe, expect, it, vi } from "vitest";
import { BOTONES_REDES, PlantillasWhatsapp, TEXTO_RECORDATORIO_REDES, type PlantillaMeta } from "../../../src/application/bot-whatsapp/casos/plantillas-whatsapp.js";

const cuenta = { wabaId: "11111", phoneNumberId: "22222", token: "token" };
const vacias = { idioma: "es", confirmacion: null, recordatorio: null, cancelacion: null, equipo: null, cierreCaja: null, sellos: null };

function armar(plantillas: PlantillaMeta[]) {
  const crearPlantilla = vi.fn(async () => ({ estado: "PENDING" }));
  const asignarPlantillas = vi.fn(async () => {});
  const renderizarRedes = vi.fn(async () => new Uint8Array([1]));
  const caso = new PlantillasWhatsapp(
    { listarPlantillas: async () => ({ plantillas, proxima: null }), crearPlantilla },
    { credencialPlantillas: async () => cuenta, asignarPlantillas, limitarCreacionPlantilla: async () => {} },
    { tarjeta: { renderizarRedes }, urlFrontend: "https://web.example/" },
  );
  return { caso, crearPlantilla, asignarPlantillas, renderizarRedes };
}

describe("plantilla del recordatorio de redes", () => {
  it("se envía a Meta como Marketing con la tarjeta de ejemplo y sus botones", async () => {
    const { caso, crearPlantilla, renderizarRedes } = armar([]);
    await caso.crear("b1", { uso: "redes", nombre: "redes_mes", idioma: "es" });
    expect(renderizarRedes).toHaveBeenCalledOnce();
    expect(crearPlantilla).toHaveBeenCalledWith("11111", "token", {
      nombre: "redes_mes", idioma: "es", texto: TEXTO_RECORDATORIO_REDES, ejemplos: ["Juan", "Filo Barber Club"],
      marketing: { imagen: new Uint8Array([1]), urlBase: "https://web.example/", botones: BOTONES_REDES },
    });
  });

  it("solo se asocia una plantilla de Marketing aprobada con la forma de redes", async () => {
    const buena: PlantillaMeta = { nombre: "redes_mes", idioma: "es", estado: "APPROVED", categoria: "MARKETING", parametros: 2, forma: "redes" };
    const { caso, asignarPlantillas } = armar([buena]);
    await caso.asociar("b1", { ...vacias, redes: "redes_mes" });
    expect(asignarPlantillas).toHaveBeenCalledOnce();

    for (const mala of [{ ...buena, categoria: "UTILITY" }, { ...buena, forma: undefined }, { ...buena, estado: "PENDING" }]) {
      await expect(armar([mala]).caso.asociar("b1", { ...vacias, redes: "redes_mes" })).rejects.toThrow("plantilla aprobada");
    }
  });

  it("una plantilla con forma de redes no sirve para los avisos de texto", async () => {
    const redes: PlantillaMeta = { nombre: "aviso", idioma: "es", estado: "APPROVED", categoria: "UTILITY", parametros: 4, forma: "redes" };
    await expect(armar([redes]).caso.asociar("b1", { ...vacias, recordatorio: "aviso" })).rejects.toThrow("plantilla aprobada");
  });
});
