import { describe, expect, it, vi } from "vitest";
import { reglasPorDefecto, exigirPermiso, type ReglasBarberia } from "../../../src/domain/barberias/reglas-barberia.js";
import { ErrorConflicto, ErrorNoAutorizado, ErrorReglaNegocio } from "../../../src/domain/compartido/error-dominio.js";
import { estadoTarjeta, SALDO_VACIO, type SaldoSellos } from "../../../src/domain/fidelidad/tarjeta-sellos.js";
import { TarjetaSellos } from "../../../src/application/fidelidad/casos/tarjeta-sellos.js";
import type { ClienteTarjeta, NuevoMovimientoSello, RepositorioSellos } from "../../../src/application/fidelidad/puertos/repositorio-sellos.js";
import { AvisarSello } from "../../../src/application/bot-whatsapp/casos/avisar-sello.js";
import { detalleSellos, filaSellos, parametrosPlantillaSellos, selloSumado } from "../../../src/application/bot-whatsapp/mensajes/textos-sellos.js";
import type { TarjetaClienteAviso } from "../../../src/application/bot-whatsapp/puertos/tarjetas-clientes.js";
import type { MensajeSaliente } from "../../../src/application/bot-whatsapp/mensajes/mensaje-saliente.js";
import type { EnviadorMensajes } from "../../../src/application/bot-whatsapp/casos/enviador-mensajes.js";

const BARBERIA = "b1";
const LUIS: ClienteTarjeta = { id: "c1", nombre: "Luis Rojas", telefono: "+59171111111" };
const dueno = { administradorId: "d1", ip: null, rol: "DUENO" as const };
const barbero = { administradorId: "x1", ip: null, rol: "BARBERO" as const };
const DIA = 86_400_000;
const fidelidad = (cambios: Partial<ReglasBarberia["fidelidad"]> = {}) => ({ ...reglasPorDefecto().fidelidad, ...cambios });

describe("estado de la tarjeta", () => {
  const ahora = new Date("2026-12-20T12:00:00Z");
  const saldo = (n: number, diasAtras = 1): SaldoSellos => ({ saldo: n, ultimoSello: new Date(ahora.getTime() - diasAtras * DIA), canjes: 0 });

  it("cuenta cuántos faltan y cuándo el premio está listo", () => {
    expect(estadoTarjeta(SALDO_VACIO, fidelidad(), ahora)).toMatchObject({ sellos: 0, meta: 6, faltan: 6, premioListo: false });
    expect(estadoTarjeta(saldo(4), fidelidad(), ahora)).toMatchObject({ sellos: 4, faltan: 2, premioListo: false });
    expect(estadoTarjeta(saldo(6), fidelidad(), ahora)).toMatchObject({ faltan: 0, premioListo: true });
  });

  it("los sellos vencen tras 6 meses sin volver, solo si la regla lo dice", () => {
    expect(estadoTarjeta(saldo(4, 200), fidelidad(), ahora)).toMatchObject({ sellos: 4, vencidos: 0 });
    expect(estadoTarjeta(saldo(4, 200), fidelidad({ sellosVencen: true }), ahora)).toMatchObject({ sellos: 0, vencidos: 4 });
    expect(estadoTarjeta(saldo(4, 170), fidelidad({ sellosVencen: true }), ahora)).toMatchObject({ sellos: 4, vencidos: 0 });
  });
});

function mundo(reglas: ReglasBarberia = reglasPorDefecto()) {
  const movimientos: NuevoMovimientoSello[] = [];
  const avisos: string[] = [];
  const auditados: string[] = [];
  const reloj = { actual: new Date("2026-06-01T15:00:00Z"), ahora: () => reloj.actual };
  const reservas: Record<string, ClienteTarjeta> = {};
  const saldoDe = (clienteId: string): SaldoSellos => {
    const mios = movimientos.filter((m) => m.clienteId === clienteId);
    if (mios.length === 0) return SALDO_VACIO;
    const sumas = mios.filter((m) => m.tipo === "visita" || m.tipo === "manual").map((m) => m.creadoEn.getTime());
    return {
      saldo: mios.reduce((a, m) => a + m.cantidad, 0),
      ultimoSello: sumas.length ? new Date(Math.max(...sumas)) : null,
      canjes: mios.filter((m) => m.tipo === "canje").length,
    };
  };
  const repo: RepositorioSellos = {
    saldo: async (_b, id) => saldoDe(id),
    saldos: async (_b, ids) => new Map(ids.filter((id) => movimientos.some((m) => m.clienteId === id)).map((id) => [id, saldoDe(id)])),
    registrar: async (nuevos) => {
      if (nuevos.some((n) => n.reservaId && movimientos.some((m) => m.reservaId === n.reservaId))) return false;
      movimientos.push(...nuevos);
      return true;
    },
    cliente: async (_b, id) => (id === LUIS.id ? LUIS : null),
    clientePorTelefono: async (_b, tel) => (tel === LUIS.telefono ? LUIS : null),
    clienteDeReserva: async (_b, id) => reservas[id] ?? null,
  };
  const tarjeta = new TarjetaSellos({
    sellos: repo,
    reglas: { obtener: async () => reglas, exigir: async (_b, rol, accion) => exigirPermiso(reglas, rol, accion) },
    notificador: { selloSumado: async (e) => void avisos.push(e.clienteId) },
    auditoria: { registrar: async (_a, e) => void auditados.push(e.accion) },
    reloj,
  });
  /** Cobra n citas de Luis, una por día. */
  const visitas = async (n: number) => {
    for (let i = 0; i < n; i++) {
      const id = `r${movimientos.length}-${i}`;
      reservas[id] = LUIS;
      await tarjeta.sumarVisita(dueno, BARBERIA, id);
      reloj.actual = new Date(reloj.actual.getTime() + DIA);
    }
  };
  return { tarjeta, movimientos, avisos, auditados, reloj, reservas, visitas };
}

describe("tarjeta de sellos", () => {
  it("cada cita cobrada suma un sello y avisa al cliente; una cita no suma dos veces", async () => {
    const m = mundo();
    m.reservas.r1 = LUIS;
    const t = await m.tarjeta.sumarVisita(dueno, BARBERIA, "r1");
    expect(t).toMatchObject({ sellos: 1, faltan: 5, nueva: false, premio: "Corte gratis" });
    expect(await m.tarjeta.sumarVisita(dueno, BARBERIA, "r1")).toMatchObject({ sellos: 1 });
    expect(m.avisos).toEqual(["c1"]);
  });

  it("con 6 sellos el premio está listo; al canjearlo la tarjeta vuelve a empezar", async () => {
    const m = mundo();
    await m.visitas(6);
    m.reservas.gratis = LUIS;
    expect(await m.tarjeta.deReserva(BARBERIA, "gratis")).toMatchObject({ sellos: 6, premioListo: true });
    await m.tarjeta.exigirPremio(BARBERIA, "gratis");
    expect(await m.tarjeta.canjear(dueno, BARBERIA, "gratis")).toMatchObject({ sellos: 0, canjes: 1, premioListo: false });
    await expect(m.tarjeta.canjear(dueno, BARBERIA, "gratis")).rejects.toThrow(ErrorReglaNegocio);
  });

  it("no canjea sin el premio, ni dos veces la misma cita", async () => {
    const m = mundo();
    await m.visitas(3);
    m.reservas.r9 = LUIS;
    await expect(m.tarjeta.exigirPremio(BARBERIA, "r9")).rejects.toThrow(/faltan 3/);
    await m.visitas(3);
    await m.tarjeta.canjear(dueno, BARBERIA, "r9");
    await m.visitas(6);
    await expect(m.tarjeta.canjear(dueno, BARBERIA, "r9")).rejects.toThrow(ErrorConflicto);
  });

  it("si vencen, al volver tras 6 meses empieza de cero (y queda anotado)", async () => {
    const reglas = reglasPorDefecto();
    reglas.fidelidad.sellosVencen = true;
    const m = mundo(reglas);
    await m.visitas(4);
    m.reloj.actual = new Date(m.reloj.actual.getTime() + 200 * DIA);
    expect(await m.tarjeta.deCliente(BARBERIA, LUIS.id)).toMatchObject({ sellos: 0 });
    m.reservas.vuelve = LUIS;
    expect(await m.tarjeta.sumarVisita(dueno, BARBERIA, "vuelve")).toMatchObject({ sellos: 1 });
    expect(m.movimientos.find((x) => x.tipo === "vencido")).toMatchObject({ cantidad: -4 });
  });

  it("sello a mano: exige ver clientes y queda en la auditoría", async () => {
    const m = mundo();
    expect(await m.tarjeta.sumarManual(dueno, BARBERIA, LUIS.id)).toMatchObject({ sellos: 1 });
    expect(m.movimientos[0]).toMatchObject({ tipo: "manual", reservaId: null });
    expect(m.auditados).toEqual(["cliente.sello"]);
    await expect(m.tarjeta.sumarManual(barbero, BARBERIA, LUIS.id)).rejects.toThrow(ErrorNoAutorizado);
  });

  it("la web ve la tarjeta del teléfono verificado; un teléfono nuevo empieza vacío", async () => {
    const m = mundo();
    await m.visitas(4);
    expect(await m.tarjeta.porTelefono(BARBERIA, LUIS.telefono)).toMatchObject({ sellos: 4, faltan: 2 });
    expect(await m.tarjeta.porTelefono(BARBERIA, "+59170000000")).toMatchObject({ sellos: 0, nueva: true });
  });

  it("apagada: no suma ni muestra nada, y sin WhatsApp no avisa", async () => {
    const apagada = reglasPorDefecto();
    apagada.fidelidad.activa = false;
    const m = mundo(apagada);
    m.reservas.r1 = LUIS;
    expect(await m.tarjeta.sumarVisita(dueno, BARBERIA, "r1")).toBeNull();
    expect(await m.tarjeta.porTelefono(BARBERIA, LUIS.telefono)).toBeNull();
    expect(m.movimientos).toHaveLength(0);

    const callada = reglasPorDefecto();
    callada.fidelidad.enviarWhatsapp = false;
    const n = mundo(callada);
    await n.visitas(1);
    expect(n.avisos).toHaveLength(0);
  });

  it("lista del panel: la tarjeta de cada cliente", async () => {
    const m = mundo();
    await m.visitas(2);
    const mapa = await m.tarjeta.deClientes(BARBERIA, [LUIS.id, "otro"]);
    expect(mapa?.get(LUIS.id)).toMatchObject({ sellos: 2 });
    expect(mapa?.get("otro")).toMatchObject({ sellos: 0, nueva: true });
  });
});

describe("aviso del sello por WhatsApp", () => {
  const t = (cambios: Partial<TarjetaClienteAviso> = {}): TarjetaClienteAviso => ({
    nombre: "Luis Rojas", telefono: LUIS.telefono, sellos: 5, meta: 6, faltan: 1, premio: "Corte gratis", premioListo: false, ...cambios,
  });

  it("dice cuántos lleva y cuánto le falta", () => {
    expect(filaSellos(t())).toBe("●●●●●○");
    const m = selloSumado(t(), "La Mafia");
    expect(m.tipo === "texto" && m.texto).toContain("¡Gracias por venir, Luis!");
    expect(m.tipo === "texto" && m.texto).toContain("llevas *5/6*");
    expect(detalleSellos(t())).toBe("Te falta 1 visita para tu premio: corte gratis.");
    expect(detalleSellos(t({ sellos: 2, faltan: 4 }))).toBe("Te faltan 4 visitas para tu premio: corte gratis.");
  });

  it("con la tarjeta llena anuncia el premio", () => {
    expect(detalleSellos(t({ sellos: 6, faltan: 0, premioListo: true }))).toContain("¡Tu próxima visita: Corte gratis!");
    expect(parametrosPlantillaSellos(t({ nombre: null }), "La Mafia")).toEqual(["cliente", "La Mafia", "5/6", "Te falta 1 visita para tu premio: corte gratis."]);
  });

  const barberia = { id: BARBERIA, slug: "la-mafia", nombre: "La Mafia", direccion: null, zonaHoraria: "America/La_Paz", phoneNumberId: "pn", temaId: "base", colorPrimario: null };
  const avisar = (ultimo: Date | null, plantilla: string | null) => {
    const enviados: MensajeSaliente[] = [];
    const caso = new AvisarSello({
      directorio: { porId: async () => barberia },
      tarjetas: { tarjeta: async () => t() },
      registro: { ultimoEntrante: async () => ultimo } as never,
      enviador: { enviar: async (_b, _t, m) => (enviados.push(m), true) } as Pick<EnviadorMensajes, "enviar"> as EnviadorMensajes,
      reloj: { ahora: () => new Date("2026-12-20T12:00:00Z") },
      config: { urlFrontend: "", horasRecordatorio: 2, plantillas: { idioma: "es", confirmacion: null, recordatorio: null, cancelacion: null, equipo: null, cierreCaja: null, sellos: plantilla } },
    });
    return { caso, enviados };
  };

  it("dentro de las 24 h manda la tarjeta dibujada con el botón de reservar; si no se puede dibujar, el texto", async () => {
    const enviados: MensajeSaliente[] = [];
    const dibujar = vi.fn(async () => new Uint8Array([1, 2, 3]));
    const base = {
      directorio: { porId: async () => barberia },
      tarjetas: { tarjeta: async () => t({ sellos: 2, faltan: 4 }) },
      registro: { ultimoEntrante: async () => new Date("2026-12-20T10:00:00Z") } as never,
      enviador: { enviar: async (_b: unknown, _t: unknown, m: MensajeSaliente) => (enviados.push(m), true) } as unknown as EnviadorMensajes,
      reloj: { ahora: () => new Date("2026-12-20T12:00:00Z") },
      config: { urlFrontend: "", horasRecordatorio: 2, plantillas: { idioma: "es", confirmacion: null, recordatorio: null, cancelacion: null, equipo: null, cierreCaja: null, sellos: null } },
    };
    await new AvisarSello({ ...base, dibujar, enlaceReserva: async () => "https://web/la-mafia?t=x" }).ejecutar({ barberiaId: BARBERIA, clienteId: "c1" });
    expect(dibujar).toHaveBeenCalledWith({ barberia: "La Mafia", sellos: 2, meta: 6, premio: "Corte gratis", premioListo: false });
    expect(enviados[0]).toMatchObject({ tipo: "enlace", textoBoton: "Reservar mi cita", url: "https://web/la-mafia?t=x", imagen: new Uint8Array([1, 2, 3]) });
    // Con imagen no se repite la fila de puntos: los sellos se ven en la tarjeta.
    expect(enviados[0]!.tipo === "enlace" && enviados[0]!.cuerpo).not.toContain("●");

    await new AvisarSello({ ...base, dibujar: async () => { throw new Error("sin fuentes"); } }).ejecutar({ barberiaId: BARBERIA, clienteId: "c1" });
    expect(enviados[1]!.tipo).toBe("texto");
  });

  it("texto dentro de las 24 h; fuera, la plantilla si existe", async () => {
    const dentro = avisar(new Date("2026-12-20T10:00:00Z"), null);
    expect(await dentro.caso.ejecutar({ barberiaId: BARBERIA, clienteId: "c1" })).toEqual({ resultado: "enviado" });
    expect(dentro.enviados[0]!.tipo).toBe("texto");

    expect(await avisar(null, null).caso.ejecutar({ barberiaId: BARBERIA, clienteId: "c1" })).toEqual({ resultado: "fuera-de-ventana-sin-plantilla" });
    const fuera = avisar(null, "sello_sumado");
    expect(await fuera.caso.ejecutar({ barberiaId: BARBERIA, clienteId: "c1" })).toEqual({ resultado: "plantilla-enviada" });
    expect(fuera.enviados[0]).toMatchObject({ tipo: "plantilla", nombre: "sello_sumado" });
  });
});
