import { beforeEach, describe, expect, it } from "vitest";
import { ErrorReglaNegocio } from "../../../src/domain/compartido/error-dominio.js";
import { FirmadorEnlacesJose } from "../../../src/infrastructure/seguridad/firmador-enlaces-jose.js";
import { AvisarCancelacionBarberia } from "../../../src/application/bot-whatsapp/casos/avisar-cancelacion-barberia.js";
import { AvisarEquipo } from "../../../src/application/bot-whatsapp/casos/avisar-equipo.js";
import { AtenderMensajeEntrante } from "../../../src/application/bot-whatsapp/casos/atender-mensaje-entrante.js";
import { EnviarRecordatorio } from "../../../src/application/bot-whatsapp/casos/enviar-recordatorio.js";
import { NotificarReservaCreada } from "../../../src/application/bot-whatsapp/casos/notificar-reserva-creada.js";
import type { ConfigMensajeria } from "../../../src/application/bot-whatsapp/puertos/config-mensajeria.js";
import type { BarberiaMensajeria, ContactoEquipo } from "../../../src/application/bot-whatsapp/puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../../../src/application/bot-whatsapp/puertos/registro-mensajes.js";
import type { ReservaParaAviso, ReservasCliente } from "../../../src/application/bot-whatsapp/puertos/reservas-cliente.js";
import { EnviadorMensajes } from "../../../src/application/bot-whatsapp/casos/enviador-mensajes.js";
import type { MensajeEntrante } from "../../../src/application/bot-whatsapp/mensajes/mensaje-entrante.js";
import type { MensajeSaliente } from "../../../src/application/bot-whatsapp/mensajes/mensaje-saliente.js";
import { AJUSTES_WHATSAPP } from "../../../src/application/bot-whatsapp/puertos/conexiones-whatsapp.js";

const AHORA = new Date("2026-12-15T12:00:00Z");
const RESERVA_ID = "3f2b8c1e-9a4d-4e6f-b1c2-0d9e8f7a6b5c";
const TEL = "+59171234567";

const barberia: BarberiaMensajeria = {
  id: "b1", slug: "demo", nombre: "Barbería Demo", direccion: "Av. Arce", zonaHoraria: "America/La_Paz",
  phoneNumberId: "PNID", temaId: "nocturno", colorPrimario: "#FF6A13",
};

const TEL_BARBERO = "+59172222222";
const TEL_DUENO = "+59173333333";

class RegistroFalso implements RegistroMensajes {
  vistos = new Set<string>();
  ultimo: Date | null = null;
  /** Último mensaje de cada teléfono del equipo (los clientes usan `ultimo`). */
  ultimoPorTelefono = new Map<string, Date>();
  salientes: { telefono: string; mensaje: MensajeSaliente }[] = [];
  async registrarEntrante(_b: string, m: MensajeEntrante) {
    if (this.vistos.has(m.waMessageId)) return false;
    this.vistos.add(m.waMessageId);
    this.ultimo = m.recibidoEn;
    return true;
  }
  async registrarSaliente(_b: string, telefono: string, _id: string | null, mensaje: MensajeSaliente) { this.salientes.push({ telefono, mensaje }); }
  async ultimoEntrante(_b: string, telefono: string) { return this.ultimoPorTelefono.get(telefono) ?? this.ultimo; }
}

class ReservasFalsas implements ReservasCliente {
  reserva: ReservaParaAviso | null = null;
  acciones: string[] = [];
  rechazar = false;
  async obtener(_b: string, id: string) { return this.reserva?.id === id ? this.reserva : null; }
  async confirmar() { if (this.rechazar) throw new ErrorReglaNegocio("no"); this.acciones.push("confirmar"); }
  async cancelar() { if (this.rechazar) throw new ErrorReglaNegocio("no"); this.acciones.push("cancelar"); }
}

let registro: RegistroFalso;
let reservas: ReservasFalsas;
let enviados: { para: string; mensaje: MensajeSaliente }[];
let programados: Date[];
let config: ConfigMensajeria;
let fallarTarjeta: boolean;
let equipo: ContactoEquipo[];

function deps() {
  const enviador = new EnviadorMensajes(
    { enviar: async (_p, para, mensaje) => { enviados.push({ para, mensaje }); return { waMessageId: "w" }; } },
    registro,
  );
  const directorio = {
    porId: async (id: string) => (id === barberia.id ? barberia : null),
    porPhoneNumberId: async (id: string) => (id === barberia.phoneNumberId ? barberia : null),
    contactosEquipo: async () => equipo,
    esDelEquipo: async (_b: string, telefono: string) => equipo.some((c) => c.telefono === telefono),
    telefonoDueno: async () => equipo.find((c) => c.rol === "dueno")?.telefono ?? null,
  };
  return { enviador, directorio, reloj: { ahora: () => AHORA } };
}

function mensaje(extra: Partial<MensajeEntrante> = {}): MensajeEntrante {
  return {
    waMessageId: `wamid.${Math.random()}`, phoneNumberId: "PNID", telefono: TEL, nombrePerfil: "Andrés",
    tipo: "texto", texto: "hola", botonId: null, recibidoEn: AHORA, ...extra,
  };
}

beforeEach(() => {
  registro = new RegistroFalso();
  reservas = new ReservasFalsas();
  reservas.reserva = {
    id: RESERVA_ID, estado: "PENDIENTE", inicio: new Date("2026-12-16T14:00:00Z"), telefono: TEL,
    nombreCliente: "Andrés", servicio: "Corte", barberoId: "m1", barbero: "Mateo", precioTexto: "Bs 45",
  };
  enviados = [];
  programados = [];
  fallarTarjeta = false;
  equipo = [];
  config = { urlFrontend: "http://localhost:5173/", horasRecordatorio: 2, plantillas: { idioma: "es", confirmacion: null, recordatorio: null, cancelacion: null, equipo: null, cierreCaja: null, sellos: null } };
});

describe("bot: atender mensajes", () => {
  const firmador = new FirmadorEnlacesJose("secreto-de-prueba-suficientemente-largo-xyz");
  const atender = () => {
    const d = deps();
    return new AtenderMensajeEntrante({ ...d, registro, reservas, firmador, config });
  };

  it("a un 'hola' responde con un enlace personal que prueba su teléfono", async () => {
    expect(await atender().ejecutar(mensaje())).toBe("invitacion-enviada");
    const enviado = enviados[0]!;
    expect(enviado.para).toBe(TEL);
    expect(enviado.mensaje.tipo).toBe("enlace");
    if (enviado.mensaje.tipo !== "enlace") return;
    const url = new URL(enviado.mensaje.url);
    expect(url.origin + url.pathname).toBe("http://localhost:5173/demo");
    expect(await firmador.leerInvitacion(url.searchParams.get("t")!)).toEqual({ barberiaId: "b1", telefono: TEL, nombre: "Andrés" });
  });

  it("no responde dos veces al mismo mensaje (Meta reenvía webhooks)", async () => {
    const m = mensaje();
    await atender().ejecutar(m);
    expect(await atender().ejecutar(m)).toBe("duplicado");
    expect(enviados).toHaveLength(1);
  });

  it("ignora mensajes a números que no son de ninguna barbería", async () => {
    expect(await atender().ejecutar(mensaje({ phoneNumberId: "otro" }))).toBe("barberia-desconocida");
    expect(enviados).toHaveLength(0);
  });

  it("el botón Confirmar confirma la reserva y responde", async () => {
    expect(await atender().ejecutar(mensaje({ tipo: "boton", botonId: `confirmar:${RESERVA_ID}` }))).toBe("confirmada");
    expect(reservas.acciones).toEqual(["confirmar"]);
    expect(enviados[0]!.mensaje).toMatchObject({ tipo: "texto" });
  });

  it("el botón Cancelar cancela y ofrece agendar otra hora", async () => {
    expect(await atender().ejecutar(mensaje({ tipo: "boton", botonId: `cancelar:${RESERVA_ID}` }))).toBe("cancelada");
    expect(reservas.acciones).toEqual(["cancelar"]);
    expect(enviados[0]!.mensaje).toMatchObject({ tipo: "enlace", textoBoton: "Agendar otra" });
  });

  it("nadie puede cambiar la reserva de otro teléfono", async () => {
    const r = await atender().ejecutar(mensaje({ telefono: "+59170000000", tipo: "boton", botonId: `cancelar:${RESERVA_ID}` }));
    expect(r).toBe("reserva-no-encontrada");
    expect(reservas.acciones).toEqual([]);
  });

  it("a alguien del equipo no le ofrece reservar: le responde el asistente del equipo", async () => {
    equipo = [{ rol: "barbero", nombre: "Mateo", telefono: TEL_BARBERO }];
    expect(await atender().ejecutar(mensaje({ telefono: TEL_BARBERO }))).toBe("equipo-saludado");
    expect(enviados[0]).toMatchObject({ para: TEL_BARBERO, mensaje: { tipo: "texto" } });
    if (enviados[0]!.mensaje.tipo === "texto") expect(enviados[0]!.mensaje.texto).toContain("Barbería Demo");
  });

  it("si la reserva ya no se puede cambiar, lo explica", async () => {
    reservas.rechazar = true;
    expect(await atender().ejecutar(mensaje({ tipo: "boton", botonId: `confirmar:${RESERVA_ID}` }))).toBe("reserva-no-modificable");
  });
});

describe("aviso de reserva creada", () => {
  const notificar = (propia = barberia) => {
    const d = deps();
    return new NotificarReservaCreada({
      ...d, reservas, registro, config, directorio: { porId: async () => propia },
      tarjetas: { generar: async () => { if (fallarTarjeta) throw new Error("sin fuentes"); return new Uint8Array([1, 2, 3]); } },
      programador: { programarRecordatorio: async (_d, cuando) => { programados.push(cuando); } },
    });
  };
  const datos = { barberiaId: "b1", reservaId: RESERVA_ID };

  it("dentro de la ventana envía la tarjeta con botones y programa el recordatorio 2 h antes", async () => {
    registro.ultimo = new Date("2026-12-15T11:50:00Z");
    expect(await notificar().ejecutar(datos)).toEqual({ resultado: "enviado" });
    expect(enviados[0]!.mensaje).toMatchObject({ tipo: "botones", imagen: new Uint8Array([1, 2, 3]) });
    expect(programados).toEqual([new Date("2026-12-16T12:00:00Z")]);
  });

  it("dentro de la ventana envía una confirmación legible en texto cuando los botones están apagados", async () => {
    registro.ultimo = AHORA;
    const propia: BarberiaMensajeria = { ...barberia, ajustesWhatsapp: {
      ...AJUSTES_WHATSAPP, presentacion: { imagenes: "todas", interactivos: false },
    } };
    expect(await notificar(propia).ejecutar(datos)).toEqual({ resultado: "enviado" });
    expect(enviados[0]!.mensaje).toMatchObject({ tipo: "texto", texto: expect.stringContaining("«mis citas»") });
  });

  it("programa con el plazo de la barbería y puede apagar el recordatorio sin apagar la confirmación", async () => {
    registro.ultimo = AHORA;
    const propia = { ...barberia, ajustesWhatsapp: { ...AJUSTES_WHATSAPP, horasRecordatorio: 4 } };
    expect(await notificar(propia).ejecutar(datos)).toEqual({ resultado: "enviado" });
    expect(programados).toEqual([new Date("2026-12-16T10:00:00Z")]);
    expect(await notificar({ ...propia, ajustesWhatsapp: { ...propia.ajustesWhatsapp, recordatorios: false } }).ejecutar(datos))
      .toEqual({ resultado: "enviado" });
    expect(programados).toHaveLength(1);
    expect(enviados).toHaveLength(2);
  });

  it("anti-spam: no escribe a quien nunca escribió a la barbería (reserva hecha solo desde la web)", async () => {
    expect(await notificar().ejecutar(datos)).toEqual({ resultado: "cliente-nunca-escribio" });
    expect(enviados).toHaveLength(0);
  });

  it("fuera de la ventana usa la plantilla aprobada, o no envía si no hay", async () => {
    registro.ultimo = new Date("2026-12-10T10:00:00Z");
    expect(await notificar().ejecutar(datos)).toEqual({ resultado: "fuera-de-ventana-sin-plantilla" });
    config.plantillas.confirmacion = "reserva_confirmada";
    expect(await notificar().ejecutar(datos)).toEqual({ resultado: "plantilla-enviada" });
    expect(enviados[0]!.mensaje).toMatchObject({ tipo: "plantilla", nombre: "reserva_confirmada", parametros: ["Andrés", "Corte con Mateo", "miércoles 16 de diciembre", "10:00"] });
  });

  it("si la imagen falla, envía igual el mensaje con los botones", async () => {
    registro.ultimo = AHORA;
    fallarTarjeta = true;
    const r = await notificar().ejecutar(datos);
    expect(r.resultado).toBe("enviado-sin-imagen");
    expect(enviados[0]!.mensaje).toMatchObject({ tipo: "botones", imagen: undefined });
  });

  it("no avisa reservas canceladas antes de procesar la tarea", async () => {
    reservas.reserva!.estado = "CANCELADA";
    expect(await notificar().ejecutar(datos)).toEqual({ resultado: "reserva-no-vigente" });
    expect(programados).toHaveLength(0);
  });

  it("respeta la opción de desactivar los avisos al cliente", async () => {
    const propia = { ...barberia, ajustesWhatsapp: {
      ...AJUSTES_WHATSAPP, funciones: { ...AJUSTES_WHATSAPP.funciones, avisarCliente: false },
    } };
    registro.ultimo = AHORA;
    expect(await notificar(propia).ejecutar(datos)).toEqual({ resultado: "aviso-desactivado" });
    expect(enviados).toHaveLength(0);
    expect(programados).toHaveLength(0);
  });

  it("con la cita ya confirmada (desde el chat) envía la tarjeta sin volver a preguntar", async () => {
    reservas.reserva!.estado = "CONFIRMADA";
    registro.ultimo = AHORA;
    expect((await notificar().ejecutar(datos)).resultado).toMatch(/^enviado/);
    expect(enviados).toHaveLength(1);
    const tarjeta = JSON.stringify(enviados[0]);
    expect(tarjeta).toContain("está confirmada");
    expect(tarjeta).not.toContain("¿Nos confirmas");
    expect(tarjeta).not.toContain('"confirmar:');
    expect(programados).toHaveLength(1);
  });

  it("con la cita ya confirmada y fuera de las 24 h no gasta una plantilla", async () => {
    reservas.reserva!.estado = "CONFIRMADA";
    registro.ultimo = new Date(+AHORA - 48 * 3_600_000);
    expect(await notificar().ejecutar(datos)).toEqual({ resultado: "reserva-ya-confirmada" });
    expect(enviados).toHaveLength(0);
  });

  it("no programa recordatorio si la cita es en menos de 2 h", async () => {
    reservas.reserva!.inicio = new Date("2026-12-15T13:00:00Z");
    registro.ultimo = AHORA;
    await notificar().ejecutar(datos);
    expect(programados).toHaveLength(0);
  });
});

describe("recordatorio", () => {
  const recordar = () => new EnviarRecordatorio({ ...deps(), reservas, registro, config });
  const datos = { barberiaId: "b1", reservaId: RESERVA_ID, inicio: "2026-12-16T14:00:00.000Z" };

  it("se envía si la reserva sigue en pie y el cliente está en ventana", async () => {
    registro.ultimo = new Date("2026-12-15T09:00:00Z");
    expect(await recordar().ejecutar(datos)).toEqual({ resultado: "enviado" });
  });

  it("descarta un recordatorio pendiente si la barbería lo deshabilitó", async () => {
    const directorio = { ...deps().directorio, porId: async () => ({
      ...barberia, ajustesWhatsapp: { ...AJUSTES_WHATSAPP, recordatorios: false },
    }) };
    const caso = new EnviarRecordatorio({ ...deps(), directorio, reservas, registro, config });
    expect(await caso.ejecutar(datos)).toEqual({ resultado: "aviso-desactivado" });
    expect(enviados).toHaveLength(0);
  });

  it("se descarta si la cita se canceló o se movió", async () => {
    registro.ultimo = AHORA;
    expect(await recordar().ejecutar({ ...datos, inicio: "2026-12-16T15:00:00.000Z" })).toEqual({ resultado: "reserva-reprogramada" });
    reservas.reserva!.estado = "CANCELADA";
    expect(await recordar().ejecutar(datos)).toEqual({ resultado: "reserva-no-vigente" });
    expect(enviados).toHaveLength(0);
  });

  it("fuera de ventana usa la plantilla de recordatorio si existe", async () => {
    registro.ultimo = new Date("2026-12-01T09:00:00Z");
    config.plantillas.recordatorio = "recordatorio_cita";
    expect(await recordar().ejecutar(datos)).toEqual({ resultado: "plantilla-enviada" });
  });

  it.each([true, false])("si Meta cerró la ventana, usa la plantilla solo si está configurada (%s)", async (conPlantilla) => {
    registro.ultimo = AHORA;
    config.plantillas.recordatorio = conPlantilla ? "recordatorio_cita" : null;
    const intentos: MensajeSaliente["tipo"][] = [];
    const enviador = new EnviadorMensajes({ enviar: async (_numero, _telefono, mensaje) => {
      intentos.push(mensaje.tipo);
      if (mensaje.tipo !== "plantilla") throw Object.assign(new Error("Ventana cerrada"), { codigoMeta: 131047, estadoHttp: 400 });
      return { waMessageId: "wamid.plantilla" };
    } }, registro);
    const caso = new EnviarRecordatorio({ ...deps(), enviador, reservas, registro, config });
    expect(await caso.ejecutar(datos)).toEqual({ resultado: conPlantilla ? "plantilla-enviada" : "fuera-de-ventana-sin-plantilla" });
    expect(intentos).toEqual(conPlantilla ? ["botones", "plantilla"] : ["botones"]);
  });
});

describe("aviso de cancelación hecha por la barbería", () => {
  const firmador = new FirmadorEnlacesJose("secreto-de-prueba-suficientemente-largo-xyz");
  const avisar = () => new AvisarCancelacionBarberia({ ...deps(), registro, reservas, firmador, config });
  const datos = { barberiaId: "b1", reservaId: RESERVA_ID };

  beforeEach(() => {
    reservas.reserva = { ...reservas.reserva!, estado: "CANCELADA" };
  });

  it("le explica qué cita se canceló y le da un enlace personal para elegir otra hora", async () => {
    registro.ultimo = new Date(AHORA.getTime() - 3_600_000);
    expect(await avisar().ejecutar(datos)).toEqual({ resultado: "enviado" });
    const m = enviados[0]!.mensaje;
    expect(enviados[0]!.para).toBe(TEL);
    expect(m.tipo).toBe("enlace");
    if (m.tipo !== "enlace") return;
    expect(m.cuerpo).toContain("Barbería Demo* tuvo que cancelar");
    expect(m.cuerpo).toContain("Corte con Mateo");
    const t = new URL(m.url).searchParams.get("t")!;
    expect(await firmador.leerInvitacion(t)).toEqual({ barberiaId: "b1", telefono: TEL, nombre: "Andrés" });
  });

  it("anti-spam y ventana de 24 h: no escribe a quien nunca escribió ni fuera de ventana sin plantilla", async () => {
    expect(await avisar().ejecutar(datos)).toEqual({ resultado: "cliente-nunca-escribio" });
    registro.ultimo = new Date(AHORA.getTime() - 30 * 3_600_000);
    expect(await avisar().ejecutar(datos)).toEqual({ resultado: "fuera-de-ventana-sin-plantilla" });
    config.plantillas.cancelacion = "cita_cancelada";
    expect(await avisar().ejecutar(datos)).toEqual({ resultado: "plantilla-enviada" });
    expect(enviados[0]!.mensaje).toMatchObject({ tipo: "plantilla", nombre: "cita_cancelada" });
  });

  it("no avisa si la cita volvió a estar vigente o ya pasó", async () => {
    registro.ultimo = AHORA;
    reservas.reserva = { ...reservas.reserva!, estado: "CONFIRMADA" };
    expect(await avisar().ejecutar(datos)).toEqual({ resultado: "reserva-no-vigente" });
    reservas.reserva = { ...reservas.reserva!, estado: "CANCELADA", inicio: new Date(AHORA.getTime() - 60_000) };
    expect(await avisar().ejecutar(datos)).toEqual({ resultado: "reserva-no-vigente" });
    expect(enviados).toHaveLength(0);
  });
});

describe("avisos al equipo (barbero y dueño)", () => {
  const avisar = () => new AvisarEquipo({ ...deps(), registro, reservas, config });
  const datos = (evento: "creada" | "confirmada" | "cancelada") => ({ barberiaId: "b1", reservaId: RESERVA_ID, evento });
  const hace = (horas: number) => new Date(AHORA.getTime() - horas * 3_600_000);

  beforeEach(() => {
    equipo = [
      { rol: "barbero", nombre: "Mateo", telefono: TEL_BARBERO },
      { rol: "dueno", nombre: null, telefono: TEL_DUENO },
    ];
    // Los dos escribieron hace poco al número de la barbería: se les puede escribir sin plantilla.
    registro.ultimoPorTelefono.set(TEL_BARBERO, hace(1));
    registro.ultimoPorTelefono.set(TEL_DUENO, hace(2));
  });

  it("avisa de la cita nueva al barbero y al dueño, con el cliente y su teléfono", async () => {
    const r = await avisar().ejecutar(datos("creada"));
    expect(r.resultado).toBe("enviado");
    expect(enviados.map((e) => e.para)).toEqual([TEL_BARBERO, TEL_DUENO]);
    const m = enviados[0]!.mensaje;
    expect(m.tipo).toBe("botones");
    if (m.tipo !== "botones") return;
    expect(m.cuerpo).toContain("Nueva cita");
    expect(m.cuerpo).toContain(`Andrés · ${TEL}`);
    expect(m.cuerpo).toContain("Corte con Mateo");
    // El barbero y el dueño pueden confirmar o cancelar desde el aviso.
    expect(m.botones.map((b) => b.id)).toEqual([`eq-confirmar:${reservas.reserva!.id}`, `eq-cancelar:${reservas.reserva!.id}`]);
  });

  it("cuenta si el cliente confirmó o canceló", async () => {
    reservas.reserva!.estado = "CONFIRMADA";
    await avisar().ejecutar(datos("confirmada"));
    reservas.reserva!.estado = "CANCELADA";
    await avisar().ejecutar(datos("cancelada"));
    const textos = enviados.map((e) => (e.mensaje.tipo === "texto" ? e.mensaje.texto : ""));
    expect(textos[0]).toContain("confirmada por el cliente");
    expect(textos[2]).toContain("cancelada por el cliente");
    expect(textos[2]).toContain("quedó libre");
  });

  it("no avisa algo que ya no es cierto (la tarea llegó tarde y la cita cambió)", async () => {
    reservas.reserva!.estado = "CANCELADA";
    expect((await avisar().ejecutar(datos("confirmada"))).resultado).toBe("reserva-no-vigente");
    expect((await avisar().ejecutar(datos("creada"))).resultado).toBe("reserva-no-vigente");
    expect(enviados).toHaveLength(0);
  });

  it("pasadas 24 h sin que escriban, usa la plantilla si está configurada", async () => {
    registro.ultimoPorTelefono.set(TEL_DUENO, hace(30));
    config.plantillas.equipo = "aviso_equipo";
    const r = await avisar().ejecutar(datos("creada"));
    expect(r.destinatarios).toEqual([
      { rol: "barbero", resultado: "enviado" },
      { rol: "dueno", resultado: "plantilla-enviada" },
    ]);
    expect(enviados[1]!.mensaje).toEqual({
      tipo: "plantilla",
      nombre: "aviso_equipo",
      idioma: "es",
      parametros: ["Nueva cita", `Andrés · ${TEL}`, "Corte con Mateo", "miércoles 16 de diciembre, 10:00"],
    });
  });

  it("sin plantilla, a quien no escribió en 24 h no se le envía nada", async () => {
    registro.ultimoPorTelefono.set(TEL_BARBERO, hace(30));
    registro.ultimoPorTelefono.set(TEL_DUENO, hace(30));
    const r = await avisar().ejecutar(datos("creada"));
    expect(r.resultado).toBe("fuera-de-ventana-sin-plantilla");
    expect(enviados).toHaveLength(0);
  });

  it("sin teléfonos del equipo cargados, no hace nada", async () => {
    equipo = [];
    expect((await avisar().ejecutar(datos("creada"))).resultado).toBe("sin-equipo");
  });

  it("si falla el envío a uno, el otro igual recibe el suyo y no se reintenta (no habría duplicados)", async () => {
    const base = deps();
    const enviador = new EnviadorMensajes(
      {
        enviar: async (_p, para, mensaje) => {
          if (para === TEL_DUENO) throw new Error("Meta caído");
          enviados.push({ para, mensaje });
          return { waMessageId: "w" };
        },
      },
      registro,
    );
    const r = await new AvisarEquipo({ ...base, enviador, registro, reservas, config }).ejecutar(datos("creada"));
    expect(r.resultado).toBe("enviado");
    expect(r.destinatarios).toEqual([
      { rol: "barbero", resultado: "enviado" },
      { rol: "dueno", resultado: "error-envio" },
    ]);
    expect(enviados.map((e) => e.para)).toEqual([TEL_BARBERO]);
  });

  it("si fallan todos, lanza para que la cola reintente", async () => {
    const base = deps();
    const enviador = new EnviadorMensajes({ enviar: async () => { throw new Error("Meta caído"); } }, registro);
    await expect(new AvisarEquipo({ ...base, enviador, registro, reservas, config }).ejecutar(datos("creada"))).rejects.toThrow("Meta caído");
  });
});
