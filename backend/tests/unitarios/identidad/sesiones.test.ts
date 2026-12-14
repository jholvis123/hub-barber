import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../../src/compartido/aplicacion/dto/actor.js";
import type { EventoAuditoria, RegistroAuditoria } from "../../../src/compartido/aplicacion/puertos/registro-auditoria.js";
import { ErrorDemasiadosIntentos, ErrorNoAutenticado, ErrorValidacion } from "../../../src/compartido/dominio/errores/error-dominio.js";
import { CambiarContrasena } from "../../../src/modulos/identidad/aplicacion/casos-uso/cambiar-contrasena.js";
import { CrearAdministrador } from "../../../src/modulos/identidad/aplicacion/casos-uso/crear-administrador.js";
import { IniciarSesion } from "../../../src/modulos/identidad/aplicacion/casos-uso/iniciar-sesion.js";
import { ValidarSesion } from "../../../src/modulos/identidad/aplicacion/casos-uso/validar-sesion.js";
import type { AdministradorGuardado, RepositorioAdministradores } from "../../../src/modulos/identidad/aplicacion/puertos/repositorio-administradores.js";
import type { RepositorioSesiones, SesionGuardada } from "../../../src/modulos/identidad/aplicacion/puertos/repositorio-sesiones.js";
import { GeneradorTokensCripto } from "../../../src/modulos/identidad/infraestructura/seguridad/generador-tokens-cripto.js";
import { HasheadorScrypt } from "../../../src/modulos/identidad/infraestructura/seguridad/hasheador-scrypt.js";
import { LimitadorIntentosMemoria } from "../../../src/modulos/identidad/infraestructura/seguridad/limitador-intentos-memoria.js";

const HORA = 3_600_000;
const CONTRASENA = "una frase larga y segura";

class RelojFijo {
  constructor(public momento = new Date("2026-12-14T12:00:00Z")) {}
  ahora = () => this.momento;
  avanzar = (ms: number) => (this.momento = new Date(this.momento.getTime() + ms));
}

function memoria() {
  const admins = new Map<string, AdministradorGuardado>();
  const sesionesMap = new Map<string, SesionGuardada & { hashToken: string }>();
  let n = 0;
  const administradores: RepositorioAdministradores = {
    buscarPorCorreo: async (c) => [...admins.values()].find((a) => a.correo === c) ?? null,
    buscarPorId: async (id) => admins.get(id) ?? null,
    crear: async (d) => {
      const a = { ...d, id: `admin-${++n}`, activo: true };
      admins.set(a.id, a);
      const { hashContrasena: _h, activo: _a, ...pub } = a;
      return pub;
    },
    cambiarHash: async (id, h) => void (admins.get(id)!.hashContrasena = h),
    registrarIngreso: async () => {},
  };
  const sesiones: RepositorioSesiones = {
    crear: async (d) => {
      const id = `sesion-${++n}`;
      sesionesMap.set(id, { id, administradorId: d.administradorId, hashToken: d.hashToken, expiraEn: d.expiraEn, caducaEn: d.caducaEn, ultimoUsoEn: new Date(d.expiraEn.getTime() - 12 * HORA) });
      return id;
    },
    buscarPorHash: async (h) => [...sesionesMap.values()].find((s) => s.hashToken === h) ?? null,
    renovar: async (id, expiraEn, usoEn) => {
      const s = sesionesMap.get(id)!;
      s.expiraEn = expiraEn;
      s.ultimoUsoEn = usoEn;
    },
    eliminar: async (id) => void sesionesMap.delete(id),
    eliminarDeAdministrador: async (adminId, excepto) => {
      let c = 0;
      for (const s of [...sesionesMap.values()]) if (s.administradorId === adminId && s.id !== excepto) (sesionesMap.delete(s.id), c++);
      return c;
    },
  };
  const eventos: { actor: Actor | null; evento: EventoAuditoria }[] = [];
  const auditoria: RegistroAuditoria = { registrar: async (actor, evento) => void eventos.push({ actor, evento }) };
  return { admins, sesionesMap, administradores, sesiones, auditoria, eventos };
}

// Parámetros bajos: las pruebas no necesitan la lentitud de producción.
const hasheador = new HasheadorScrypt({ N: 2 ** 10, r: 8, p: 1 });
const tokens = new GeneradorTokensCripto();

describe("hash de contraseñas", () => {
  it("verifica la correcta y rechaza otras o hashes rotos", async () => {
    const hash = await hasheador.hashear(CONTRASENA);
    expect(hash).toMatch(/^scrypt\$1024\$8\$1\$/);
    expect(hash).not.toContain(CONTRASENA);
    expect(await hasheador.verificar(CONTRASENA, hash)).toBe(true);
    expect(await hasheador.verificar("otra frase cualquiera", hash)).toBe(false);
    expect(await hasheador.verificar(CONTRASENA, "basura")).toBe(false);
  });

  it("dos hashes de la misma contraseña son distintos (sal aleatoria)", async () => {
    expect(await hasheador.hashear(CONTRASENA)).not.toBe(await hasheador.hashear(CONTRASENA));
  });
});

describe("sesiones del panel", () => {
  let m: ReturnType<typeof memoria>;
  let reloj: RelojFijo;
  let iniciar: IniciarSesion;
  let validar: ValidarSesion;
  let adminId: string;

  beforeEach(async () => {
    m = memoria();
    reloj = new RelojFijo();
    const crear = new CrearAdministrador({ administradores: m.administradores, hasheador, auditoria: m.auditoria });
    adminId = (await crear.ejecutar(null, { correo: "Equipo@Bar.bo", nombre: "Equipo", contrasena: CONTRASENA, rol: "SUPERADMIN" })).id;
    iniciar = new IniciarSesion({
      ...m,
      hasheador,
      tokens,
      limitador: new LimitadorIntentosMemoria(reloj, 5, 15 * 60_000),
      reloj,
    });
    validar = new ValidarSesion({ ...m, tokens, reloj });
  });

  const entrar = (contrasena = CONTRASENA, correo = "equipo@bar.bo", ip = "1.1.1.1") =>
    iniciar.ejecutar({ correo, contrasena, ip, agente: "prueba" });

  it("entra con correo en cualquier mayúscula; guarda solo el hash del token", async () => {
    const s = await entrar(CONTRASENA, "  EQUIPO@bar.BO ");
    expect(s.administrador).toEqual({ id: adminId, correo: "equipo@bar.bo", nombre: "Equipo", rol: "SUPERADMIN", barberiaId: null });
    const [guardada] = [...m.sesionesMap.values()];
    expect(guardada!.hashToken).not.toBe(s.token);
    expect(guardada!.hashToken).toBe(tokens.hash(s.token));
    expect((await validar.ejecutar(s.token)).administrador.id).toBe(adminId);
  });

  it("mismo mensaje si el correo no existe o la contraseña está mal", async () => {
    const a = await entrar("contraseña equivocada").catch((e) => e);
    const b = await entrar(CONTRASENA, "nadie@bar.bo").catch((e) => e);
    expect(a).toBeInstanceOf(ErrorNoAutenticado);
    expect(b.message).toBe(a.message);
    expect(m.eventos.filter((e) => e.evento.accion === "sesion.fallida")).toHaveLength(2);
  });

  it("bloquea 15 minutos tras 5 fallos, aunque después acierte", async () => {
    for (let i = 0; i < 5; i++) await expect(entrar("mal mal mal mal")).rejects.toThrow(ErrorNoAutenticado);
    await expect(entrar()).rejects.toThrow(ErrorDemasiadosIntentos);
    reloj.avanzar(15 * 60_000 + 1000);
    await expect(entrar()).resolves.toBeTruthy();
  });

  it("frena a quien prueba muchas cuentas desde la misma IP", async () => {
    for (let i = 0; i < 5; i++) await entrar(CONTRASENA, `otro${i}@bar.bo`, "6.6.6.6").catch(() => {});
    await expect(entrar(CONTRASENA, "equipo@bar.bo", "6.6.6.6")).rejects.toThrow(ErrorDemasiadosIntentos);
    await expect(entrar(CONTRASENA, "equipo@bar.bo", "2.2.2.2")).resolves.toBeTruthy();
  });

  it("una cuenta desactivada no entra ni conserva sus sesiones", async () => {
    const s = await entrar();
    m.admins.get(adminId)!.activo = false;
    await expect(validar.ejecutar(s.token)).rejects.toThrow(ErrorNoAutenticado);
    await expect(entrar()).rejects.toThrow(ErrorNoAutenticado);
  });

  it("vence tras 12 h sin uso; con uso se alarga, pero no más de 7 días", async () => {
    const s = await entrar();
    for (let i = 0; i < 15; i++) {
      reloj.avanzar(11 * HORA);
      await validar.ejecutar(s.token); // se usa cada 11 h: se mantiene viva...
    }
    reloj.avanzar(11 * HORA); // 176 h: ...hasta pasar los 7 días (168 h)
    await expect(validar.ejecutar(s.token)).rejects.toThrow(/venció/);

    const otra = await entrar();
    reloj.avanzar(12 * HORA + 1);
    await expect(validar.ejecutar(otra.token)).rejects.toThrow(/venció/);
  });

  it("token inventado o ausente: no autenticado", async () => {
    await expect(validar.ejecutar(undefined)).rejects.toThrow(ErrorNoAutenticado);
    await expect(validar.ejecutar(tokens.nuevo())).rejects.toThrow(ErrorNoAutenticado);
  });

  it("cambiar la contraseña cierra las otras sesiones y exige la actual", async () => {
    const aqui = await entrar();
    const otroEquipo = await entrar();
    const sesionAqui = await validar.ejecutar(aqui.token);
    const cambiar = new CambiarContrasena({ ...m, hasheador });
    const actor = { administradorId: adminId, ip: null };

    await expect(cambiar.ejecutar(actor, sesionAqui.sesionId, "no es la actual", "otra frase bien larga")).rejects.toThrow(ErrorValidacion);
    await expect(cambiar.ejecutar(actor, sesionAqui.sesionId, CONTRASENA, "corta")).rejects.toThrow(/12 caracteres/);
    expect(await cambiar.ejecutar(actor, sesionAqui.sesionId, CONTRASENA, "otra frase bien larga")).toEqual({ sesionesCerradas: 1 });

    await expect(validar.ejecutar(aqui.token)).resolves.toBeTruthy();
    await expect(validar.ejecutar(otroEquipo.token)).rejects.toThrow(ErrorNoAutenticado);
    await expect(entrar("otra frase bien larga")).resolves.toBeTruthy();
  });
});

describe("crear administrador", () => {
  it("valida correo, contraseña y que no se repita", async () => {
    const m = memoria();
    const crear = new CrearAdministrador({ administradores: m.administradores, hasheador, auditoria: m.auditoria });
    const base = { correo: "ana@bar.bo", nombre: "Ana", contrasena: CONTRASENA, rol: "SUPERADMIN" as const };
    await expect(crear.ejecutar(null, { ...base, correo: "no-es-correo" })).rejects.toThrow(/Correo/);
    await expect(crear.ejecutar(null, { ...base, contrasena: "aaaaaaaaaaaaaaa" })).rejects.toThrow(/repetitiva/);
    await expect(crear.ejecutar(null, { ...base, contrasena: "ana-y-su-barberia" })).rejects.toThrow(/correo/);
    await crear.ejecutar(null, base);
    await expect(crear.ejecutar(null, { ...base, correo: "ANA@bar.bo" })).rejects.toThrow(/Ya existe/);
  });
});
