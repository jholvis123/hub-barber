import { describe, expect, it } from "vitest";
import { AdministrarUsuarios } from "../../../src/application/sesiones/casos/administrar-usuarios.js";
import type { DatosNuevoAdministrador } from "../../../src/application/sesiones/casos/crear-administrador.js";
import type { AdministradorGuardado, RepositorioAdministradores } from "../../../src/application/sesiones/puertos/repositorio-administradores.js";
import { ErrorNoEncontrado, ErrorValidacion } from "../../../src/domain/compartido/error-dominio.js";

const BARBERIA = "11111111-1111-4111-8111-111111111111";
const actor = { administradorId: "super", ip: null, rol: "SUPERADMIN" as const };

function preparar(cuentas: AdministradorGuardado[] = []) {
  const creadas: DatosNuevoAdministrador[] = [];
  const accesos: { barberoId: string; correo: string }[] = [];
  const cambios: { id: string; activo: boolean }[] = [];
  const administradores = {
    buscarPorId: async (id: string) => cuentas.find((c) => c.id === id) ?? null,
    listarEquipo: async () => [],
    cambiarActivoCerrandoSesiones: async (id: string, activo: boolean) => void cambios.push({ id, activo }),
  } as unknown as RepositorioAdministradores;
  const caso = new AdministrarUsuarios({
    administradores,
    crear: { ejecutar: async (_a: unknown, d: DatosNuevoAdministrador) => (creadas.push(d), { id: "nuevo", ...d, barberiaId: d.barberiaId ?? null }) } as never,
    accesoBarbero: { crear: async (_a, _b, barberoId, d) => (accesos.push({ barberoId, correo: d.correo }), { id: "acceso", correo: d.correo, activo: true }) },
    auditoria: { registrar: async () => {} },
  });
  return { caso, creadas, accesos, cambios };
}

describe("usuarios del panel", () => {
  it("crea un cajero con su barbería", async () => {
    const { caso, creadas } = preparar();
    await caso.crear(actor, { rol: "CAJERO", barberiaId: BARBERIA, nombre: "Ana", correo: "ana@caja.bo", contrasena: "una frase larga y segura" });
    expect(creadas[0]).toMatchObject({ rol: "CAJERO", barberiaId: BARBERIA, nombre: "Ana" });
  });

  it("al barbero le da acceso sobre su ficha", async () => {
    const { caso, accesos } = preparar();
    await caso.crear(actor, { rol: "BARBERO", barberiaId: BARBERIA, barberoId: "b1", correo: "mateo@x.bo", contrasena: "una frase larga y segura" });
    expect(accesos).toEqual([{ barberoId: "b1", correo: "mateo@x.bo" }]);
    await expect(caso.crear(actor, { rol: "BARBERO", barberiaId: BARBERIA, correo: "x@x.bo", contrasena: "x" })).rejects.toBeInstanceOf(ErrorValidacion);
  });

  it("quita el acceso cerrando sesiones, pero no toca a un superadmin", async () => {
    const base = { correo: "a@b.bo", nombre: "A", hashContrasena: "h", activo: true, barberiaId: BARBERIA };
    const { caso, cambios } = preparar([
      { ...base, id: "cajero", rol: "CAJERO" },
      { ...base, id: "super", rol: "SUPERADMIN", barberiaId: null },
    ]);
    await caso.cambiarActivo(actor, "cajero", false);
    expect(cambios).toEqual([{ id: "cajero", activo: false }]);
    await expect(caso.cambiarActivo(actor, "super", false)).rejects.toBeInstanceOf(ErrorNoEncontrado);
  });
});
