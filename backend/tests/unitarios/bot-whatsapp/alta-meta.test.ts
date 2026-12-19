import { afterEach, expect, it, vi } from "vitest";
import { AltaMetaHttp } from "../../../src/infrastructure/mensajeria/whatsapp/alta-meta-http.js";
import { CifradoTokenWhatsapp } from "../../../src/infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";

const config = { appId: "12121", appSecret: "secreto-ficticio", version: "v25.0", tokenDepuracion: "depuracion-ficticia" };
const flujo = { wabaId: "12345", phoneNumberId: "67890", coexistencia: true };
const permisos = ["whatsapp_business_management", "whatsapp_business_messaging"];

afterEach(() => vi.unstubAllGlobals());

it("verifica coexistencia en Graph y nunca registra un número ya activo en la aplicación", async () => {
  const mock = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ access_token: "credencial-ficticia" }))
    .mockResolvedValueOnce(Response.json({ data: {
      app_id: config.appId, is_valid: true, scopes: permisos,
      granular_scopes: permisos.map((scope) => ({ scope, target_ids: [flujo.wabaId] })),
    } }))
    .mockResolvedValueOnce(Response.json({ data: [{ id: flujo.phoneNumberId }] }))
    .mockResolvedValueOnce(Response.json({
      id: flujo.phoneNumberId, platform_type: "CLOUD_API", is_on_biz_app: true, display_phone_number: "+1 202 555 0110",
    }))
    .mockResolvedValueOnce(Response.json({ success: true }));
  vi.stubGlobal("fetch", mock);
  const meta = new AltaMetaHttp(config);
  const datos = await meta.autorizar("codigo-ficticio", flujo, new Date());
  expect(datos).toMatchObject({ coexistencia: true, registrada: true, numero: "+12025550110" });
  await meta.activar(datos);
  expect(mock.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual([
    "/v25.0/oauth/access_token", "/v25.0/debug_token", "/v25.0/12345/phone_numbers", "/v25.0/67890", "/v25.0/12345/subscribed_apps",
  ]);
});

it("no reenvía a la aplicación el cuerpo ni la causa de errores del proveedor", async () => {
  vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockRejectedValue(new Error(`URL con ${config.appSecret}`)));
  const meta = new AltaMetaHttp(config);
  await expect(meta.autorizar("codigo-ficticio", flujo, new Date())).rejects.toThrow("No se pudo intercambiar el código en Meta");
});

it("cifra la credencial para una barbería y un número, y permite rotar la clave", () => {
  const anterior = Buffer.alloc(32, 11);
  const nueva = Buffer.alloc(32, 12);
  const viejo = new CifradoTokenWhatsapp(anterior);
  const rotacion = new CifradoTokenWhatsapp(nueva, anterior);
  const valor = viejo.cifrar("token", "barberia:numero");
  expect(rotacion.descifrar(valor, "barberia:numero")).toBe("token");
  expect(() => rotacion.descifrar(valor, "otra:numero")).toThrow();
  expect(() => viejo.descifrar(rotacion.cifrar("token", "barberia:numero"), "barberia:numero")).toThrow();
});
