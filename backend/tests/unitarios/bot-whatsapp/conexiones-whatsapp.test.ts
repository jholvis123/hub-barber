import { afterEach, expect, it, vi } from "vitest";
import { AJUSTES_WHATSAPP, type ConexionWhatsapp } from "../../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { CanalWhatsappPorBarberia, referenciaTokenWhatsapp } from "../../../src/infrastructure/mensajeria/whatsapp/canal-whatsapp-por-barberia.js";

afterEach(() => vi.unstubAllGlobals());

const mensaje = { tipo: "texto", texto: "Prueba" } as const;
const numero = "+12025550101";
const conexion = (barberiaId: string, phoneNumberId: string): ConexionWhatsapp => ({
  id: barberiaId, barberiaId, phoneNumberId, wabaId: "12345", numero, expiraEn: null,
  verificadaEn: new Date(), revocadaEn: null, ajustes: AJUSTES_WHATSAPP,
});

it("resuelve secretos por barbería y número, sin reutilizar el token global", async () => {
  const a = conexion("b1", "11111");
  const b = conexion("b2", "22222");
  const pedir = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ messages: [{ id: "wamid.prueba" }] }));
  vi.stubGlobal("fetch", pedir);
  const variables: Record<string, string> = {
    [referenciaTokenWhatsapp("b1", "11111")]: "prueba-a",
    [referenciaTokenWhatsapp("b2", "22222")]: "prueba-b",
  };
  const canal = new CanalWhatsappPorBarberia(
    { porNumero: async (id) => [a, b].find((x) => x.phoneNumberId === id) ?? null }, "v25.0",
    { barberiaId: "b1", token: "legado", simulado: null }, (referencia) => variables[referencia],
  );
  await canal.enviar("11111", numero, mensaje, "b1");
  await canal.enviar("22222", numero, mensaje, "b2");
  expect(pedir.mock.calls.map(([, init]) => new Headers(init?.headers).get("Authorization"))).toEqual(["Bearer prueba-a", "Bearer prueba-b"]);
  await expect(canal.enviar("22222", numero, mensaje, "b1")).rejects.toThrow("no está autorizada");
  await expect(canal.enviar("33333", numero, mensaje, "b2")).rejects.toThrow("No hay una conexión");
  delete variables[referenciaTokenWhatsapp("b1", "11111")];
  await expect(canal.enviar("11111", numero, mensaje, "b1")).rejects.toThrow("No se provisionó");
  b.revocadaEn = new Date();
  await expect(canal.enviar("22222", numero, mensaje, "b2")).rejects.toThrow("no está autorizada");
  expect(pedir).toHaveBeenCalledTimes(2);
});

it("verifica la credencial con el número real ante Graph antes de activar la conexión", async () => {
  const pedir = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ id: "11111", display_phone_number: numero }));
  vi.stubGlobal("fetch", pedir);
  const canal = new CanalWhatsappPorBarberia({ porNumero: async () => null }, "v25.0",
    { barberiaId: "", token: "", simulado: null }, () => "token-de-prueba");
  await canal.verificar("b1", { phoneNumberId: "11111", wabaId: "12345", numero, expiraEn: null });
  await expect(canal.verificar("b1", { phoneNumberId: "11111", wabaId: "12345", numero: "+12025550102", expiraEn: null }))
    .rejects.toThrow("No se pudo verificar");
});
