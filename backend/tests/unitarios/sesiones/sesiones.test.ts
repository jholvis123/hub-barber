import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../../src/application/compartido/seguridad/actor.js";
import type { EventoAuditoria, RegistroAuditoria } from "../../../src/application/compartido/puertos/registro-auditoria.js";
import { ErrorDemasiadosIntentos, ErrorNoAutenticado, ErrorValidacion } from "../../../src/domain/compartido/error-dominio.js";
import { esquemaCambiosBarberiaDueno } from "../../../src/api/http/barberias/barberia-admin.esquemas.js";
import { AdministrarDuenos } from "../../../src/application/sesiones/casos/administrar-duenos.js";
import { CambiarContrasena } from "../../../src/application/sesiones/casos/cambiar-contrasena.js";
import { CrearAdministrador } from "../../../src/application/sesiones/casos/crear-administrador.js";
import { IniciarSesion } from "../../../src/application/sesiones/casos/iniciar-sesion.js";
import { ValidarSesion } from "../../../src/application/sesiones/casos/validar-sesion.js";
import type { AdministradorGuardado, RepositorioAdministradores } from "../../../src/application/sesiones/puertos/repositorio-administradores.js";
import type { RepositorioSesiones, SesionGuardada } from "../../../src/application/sesiones/puertos/repositorio-sesiones.js";
import { GeneradorTokensCripto } from "../../../src/infrastructure/seguridad/generador-tokens-cripto.js";
import { HasheadorScrypt } from "../../../src/infrastructure/seguridad/hasheador-scrypt.js";
import { LimitadorIntentosMemoria } from "../../../src/infrastructure/seguridad/limitador-intentos-memoria.js";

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
    listarDuenos: async (barberiaId) =>
      [...admins.values()]
        .filter((a) => a.rol === "DUENO" && a.barberiaId === barberiaId)
        .map((a) => ({ id: a.id, correo: a.correo, nombre: a.nombre, activo: a.activo, ultimoIngresoEn: null })),
    cambiarActivo: async (id, activo) => void (admins.get(id)!.activo = activo),
    eliminarCuentaEquipo: async (id) => admins.get(id)?.rol !== "SUPERADMIN" && admins.delete(id),
    listarEquipo: async () => [],
    cambiarActivoCerrandoSesiones: async (id, activo) => void (admins.get(id)!.activo = activo),
  };
  const sesiones: RepositorioSesiones = {
    crear: async (d) => {
      const id = `sesion-${++n}`;
      sesionesMap.set(id, { ...d, id, ultimoUsoEn: new Date(d.expiraEn.getTime() - 12 * HORA) });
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

  it("un cambio en el acceso invalida la versión anterior incluso si la sesión todavía existe", async () => {
    const anterior = await entrar();
    m.admins.get(adminId)!.versionAcceso = 1;
    await expect(validar.ejecutar(anterior.token)).rejects.toThrow(ErrorNoAutenticado);
    const nueva = await entrar();
    const sesion = await validar.ejecutar(nueva.token);
    expect(sesion.administrador).not.toHaveProperty("versionAcceso");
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

describe("cuentas de dueño", () => {
  const actor = { administradorId: "super", ip: null };

  it("se crean atadas a su barbería y al desactivarlas se cierran sus sesiones", async () => {
    const m = memoria();
    const crear = new CrearAdministrador({ administradores: m.administradores, hasheador, auditoria: m.auditoria });
    const duenos = new AdministrarDuenos({ administradores: m.administradores, sesiones: m.sesiones, crear, auditoria: m.auditoria });
    const dueno = await duenos.crear(actor, "barberia-1", { correo: "dueno@bar.bo", nombre: "Dueño", contrasena: CONTRASENA });
    expect(m.admins.get(dueno.id)).toMatchObject({ rol: "DUENO", barberiaId: "barberia-1" });
    expect(await duenos.listar("barberia-1")).toHaveLength(1);
    expect(await duenos.listar("barberia-2")).toHaveLength(0);

    await m.sesiones.crear({ administradorId: dueno.id, hashToken: "h", expiraEn: new Date(), caducaEn: new Date(), ip: null, agente: null });
    await expect(duenos.cambiarActivo(actor, "barberia-2", dueno.id, false)).rejects.toThrow(/no existe/);
    await duenos.cambiarActivo(actor, "barberia-1", dueno.id, false);
    expect(m.admins.get(dueno.id)!.activo).toBe(false);
    expect(m.sesionesMap.size).toBe(0);
  });

  it("se eliminan solo desde su barbería", async () => {
    const m = memoria();
    const crear = new CrearAdministrador({ administradores: m.administradores, hasheador, auditoria: m.auditoria });
    const duenos = new AdministrarDuenos({ administradores: m.administradores, sesiones: m.sesiones, crear, auditoria: m.auditoria });
    const dueno = await duenos.crear(actor, "barberia-1", { correo: "chau@bar.bo", nombre: "Dueño", contrasena: CONTRASENA });
    await expect(duenos.eliminar(actor, "barberia-2", dueno.id)).rejects.toThrow(/no existe/);
    await duenos.eliminar(actor, "barberia-1", dueno.id);
    expect(await duenos.listar("barberia-1")).toHaveLength(0);
  });

  it("el dueño no puede cambiar slug, tema, estilos, WhatsApp de Meta ni el estado", () => {
    expect(esquemaCambiosBarberiaDueno.safeParse({ nombre: "Nuevo nombre" }).success).toBe(true);
    expect(esquemaCambiosBarberiaDueno.safeParse({ whatsappDueno: "+59171234567" }).success).toBe(false);
    expect(esquemaCambiosBarberiaDueno.safeParse({ ubicacion: { lat: -17.39, lng: -66.15 } }).success).toBe(true);
    expect(esquemaCambiosBarberiaDueno.safeParse({ ubicacion: null }).success).toBe(true);
    for (const campo of [{ slug: "otra" }, { temaId: "editorial" }, { whatsappPhoneNumberId: "1" }, { activa: false }, { zonaHoraria: "UTC" }, { estiloServicios: "miniatura" }, { estiloBarberos: "anillo" }]) {
      expect(esquemaCambiosBarberiaDueno.safeParse(campo).success).toBe(false);
    }
  });
});
