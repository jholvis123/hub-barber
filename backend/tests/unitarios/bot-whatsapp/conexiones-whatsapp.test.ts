import { afterEach, expect, it, vi } from "vitest";
import { AJUSTES_WHATSAPP, type ConexionWhatsapp } from "../../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";
import { CanalWhatsappPorBarberia } from "../../../src/infrastructure/mensajeria/whatsapp/canal-whatsapp-por-barberia.js";

afterEach(() => vi.unstubAllGlobals());

const mensaje = { tipo: "texto", texto: "Prueba" } as const;
const numero = "+12025550101";
const conexion = (barberiaId: string, phoneNumberId: string): ConexionWhatsapp => ({
  id: barberiaId, barberiaId, phoneNumberId, wabaId: "12345", numero, expiraEn: null,
  verificadaEn: new Date(), revocadaEn: null, ajustes: AJUSTES_WHATSAPP,
});

it("prioriza el nombre corto y conserva el anterior para su barbería", async () => {
  const a = conexion("c4f14fc4-3f12-406d-a64a-518fff029b32", "11111");
  const b = conexion("b2", "22222");
  const pedir = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ messages: [{ id: "wamid.prueba" }] }));
  vi.stubGlobal("fetch", pedir);
  const variables: Record<string, string> = {
    WHATSAPP_CONN_11111: "prueba-nuevo",
    WHATSAPP_CONN_C4F14FC4_3F12_406D_A64A_518FFF029B32_11111: "prueba-anterior",
    WHATSAPP_CONN_22222: "prueba-b",
  };
  const secreto = vi.fn((referencia: string) => variables[referencia]);
  const canal = new CanalWhatsappPorBarberia(
    { porNumero: async (id) => [a, b].find((x) => x.phoneNumberId === id) ?? null, porNumeroLegado: async () => null }, "v25.0",
    { barberiaId: a.barberiaId, token: "legado", simulado: null }, secreto,
  );
  await canal.enviar("11111", numero, mensaje, a.barberiaId);
  delete variables.WHATSAPP_CONN_11111;
  await canal.enviar("11111", numero, mensaje, a.barberiaId);
  await canal.enviar("22222", numero, mensaje, "b2");
  expect(pedir.mock.calls.map(([, init]) => new Headers(init?.headers).get("Authorization"))).toEqual([
    "Bearer prueba-nuevo", "Bearer prueba-anterior", "Bearer prueba-b",
  ]);
  secreto.mockClear();
  await expect(canal.enviar("22222", numero, mensaje, a.barberiaId)).rejects.toThrow("no está autorizada");
  await expect(canal.enviar("33333", numero, mensaje, a.barberiaId)).rejects.toThrow("No hay una conexión");
  b.revocadaEn = new Date();
  await expect(canal.enviar("22222", numero, mensaje, "b2")).rejects.toThrow("no está autorizada");
  b.revocadaEn = null;
  b.expiraEn = new Date(0);
  await expect(canal.enviar("22222", numero, mensaje, "b2")).rejects.toThrow("no está autorizada");
  await expect(canal.enviar("11111", numero, mensaje)).rejects.toThrow("No hay una conexión");
  expect(secreto).not.toHaveBeenCalled();
  delete variables.WHATSAPP_CONN_C4F14FC4_3F12_406D_A64A_518FFF029B32_11111;
  await expect(canal.enviar("11111", numero, mensaje, a.barberiaId)).rejects.toThrow("No se provisionó");
  expect(pedir).toHaveBeenCalledTimes(3);
});

it("no reintenta con otra credencial si Meta rechaza el token corto", async () => {
  const pedir = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ error: { message: "Token vencido", code: 190 } }, { status: 401 }));
  vi.stubGlobal("fetch", pedir);
  const secreto = vi.fn((referencia: string) => referencia === "WHATSAPP_CONN_11111" ? "nuevo" : "anterior");
  const canal = new CanalWhatsappPorBarberia(
    { porNumero: async () => conexion("b1", "11111"), porNumeroLegado: async () => null }, "v25.0",
    { barberiaId: "b1", token: "legado", simulado: null }, secreto,
  );
  await expect(canal.enviar("11111", numero, mensaje, "b1")).rejects.toThrow();
  expect(secreto.mock.calls).toEqual([["WHATSAPP_CONN_11111"]]);
  expect(pedir).toHaveBeenCalledOnce();
});

it("conserva el token global solo para el número legado de la barbería configurada", async () => {
  const pedir = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ messages: [{ id: "wamid.prueba" }] }));
  vi.stubGlobal("fetch", pedir);
  const legado = { barberiaId: "b1", activa: true, tieneConexionDedicada: false };
  const canal = new CanalWhatsappPorBarberia(
    { porNumero: async () => null, porNumeroLegado: async (id) => id === "11111" ? legado : null }, "v25.0",
    { barberiaId: "b1", token: "legado", simulado: null }, () => undefined,
  );
  await canal.enviar("11111", numero, mensaje, "b1");
  expect(new Headers(pedir.mock.calls[0]?.[1]?.headers).get("Authorization")).toBe("Bearer legado");
  legado.tieneConexionDedicada = true;
  await expect(canal.enviar("11111", numero, mensaje, "b1")).rejects.toThrow("No hay una conexión");
  expect(pedir).toHaveBeenCalledOnce();
});

it("verifica la credencial con el número real ante Graph antes de activar la conexión", async () => {
  const pedir = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ id: "11111", display_phone_number: numero }));
  vi.stubGlobal("fetch", pedir);
  const secreto = vi.fn(() => "token-de-prueba");
  const canal = new CanalWhatsappPorBarberia({
    porNumero: async (id) => id === "22222" ? conexion("b2", id) : null,
    porNumeroLegado: async (id) => id === "33333" ? { barberiaId: "b2", activa: true, tieneConexionDedicada: false } : null,
  }, "v25.0", { barberiaId: "", token: "", simulado: null }, secreto);
  const datos = { wabaId: "12345", numero, expiraEn: null };
  for (const phoneNumberId of ["22222", "33333"]) {
    await expect(canal.verificar("b1", { ...datos, phoneNumberId })).rejects.toThrow("otra barbería");
  }
  expect(secreto).not.toHaveBeenCalled();
  expect(pedir).not.toHaveBeenCalled();
  await canal.verificar("b1", { phoneNumberId: "11111", wabaId: "12345", numero, expiraEn: null });
  await expect(canal.verificar("b1", { phoneNumberId: "11111", wabaId: "12345", numero: "+12025550102", expiraEn: null }))
    .rejects.toThrow("No se pudo verificar");
});
