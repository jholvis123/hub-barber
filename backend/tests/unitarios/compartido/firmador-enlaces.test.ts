import { describe, expect, it } from "vitest";
import { FirmadorEnlacesJose } from "../../../src/compartido/infraestructura/seguridad/firmador-enlaces-jose.js";
import { AccesoReserva } from "../../../src/modulos/reservas/aplicacion/casos-uso/acceso-reserva.js";
import { LeerInvitacion } from "../../../src/modulos/reservas/aplicacion/casos-uso/leer-invitacion.js";
import { ErrorNoAutorizado } from "../../../src/compartido/dominio/errores/error-dominio.js";

const SECRETO = "un-secreto-de-prueba-suficientemente-largo-123";
const firmador = new FirmadorEnlacesJose(SECRETO);
const invitacion = { barberiaId: "b1", telefono: "+59171234567", nombre: "Andrés" };

describe("enlaces firmados", () => {
  it("una invitación se lee igual que se firmó", async () => {
    const token = await firmador.firmarInvitacion(invitacion);
    expect(await firmador.leerInvitacion(token)).toEqual(invitacion);
  });

  it("el teléfono no se ve en el enlace (va cifrado)", async () => {
    const token = await firmador.firmarInvitacion(invitacion);
    expect(token).not.toContain("59171234567");
    expect(Buffer.from(token.split(".")[0]!, "base64url").toString()).not.toContain("5917");
    expect(token).toMatch(/^[\w-]+(\.[\w-]*){4}$/); // seguro para URL
  });

  it("rechaza enlaces alterados, de otro secreto o de otro propósito", async () => {
    const token = await firmador.firmarInvitacion(invitacion);
    const alterado = token.slice(0, -4) + (token.endsWith("AAAA") ? "BBBB" : "AAAA");
    expect(await firmador.leerInvitacion(alterado)).toBeNull();
    expect(await new FirmadorEnlacesJose(SECRETO + "x").leerInvitacion(token)).toBeNull();
    expect(await firmador.leerGestion(token)).toBeNull();
    expect(await firmador.leerInvitacion("basura")).toBeNull();
  });

  it("rechaza enlaces vencidos", async () => {
    const corto = new FirmadorEnlacesJose(SECRETO, { invitacion: "1s", gestion: "1s" });
    const token = await corto.firmarInvitacion(invitacion);
    await new Promise((r) => setTimeout(r, 2100));
    expect(await corto.leerInvitacion(token)).toBeNull();
  });

  it("LeerInvitacion exige que sea de la misma barbería", async () => {
    const leer = new LeerInvitacion(firmador);
    const token = await firmador.firmarInvitacion(invitacion);
    await expect(leer.ejecutar(token, "b1")).resolves.toMatchObject({ telefono: "+59171234567" });
    await expect(leer.ejecutar(token, "otra")).rejects.toBeInstanceOf(ErrorNoAutorizado);
  });

  it("AccesoReserva solo vale para su reserva", async () => {
    const acceso = new AccesoReserva(firmador);
    const token = await acceso.emitir("b1", "r1");
    await expect(acceso.verificar(token, "b1", "r1")).resolves.toBeUndefined();
    await expect(acceso.verificar(token, "b1", "r2")).rejects.toBeInstanceOf(ErrorNoAutorizado);
    await expect(acceso.verificar(token, "b2", "r1")).rejects.toBeInstanceOf(ErrorNoAutorizado);
  });
});
