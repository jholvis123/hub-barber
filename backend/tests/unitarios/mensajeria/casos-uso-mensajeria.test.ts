import { beforeEach, describe, expect, it } from "vitest";
import { ErrorReglaNegocio } from "../../../src/compartido/dominio/errores/error-dominio.js";
import { FirmadorEnlacesJose } from "../../../src/compartido/infraestructura/seguridad/firmador-enlaces-jose.js";
import { AvisarCancelacionBarberia } from "../../../src/modulos/mensajeria/aplicacion/casos-uso/avisar-cancelacion-barberia.js";
import { AtenderMensajeEntrante } from "../../../src/modulos/mensajeria/aplicacion/casos-uso/atender-mensaje-entrante.js";
import { EnviarRecordatorio } from "../../../src/modulos/mensajeria/aplicacion/casos-uso/enviar-recordatorio.js";
import { NotificarReservaCreada } from "../../../src/modulos/mensajeria/aplicacion/casos-uso/notificar-reserva-creada.js";
import type { ConfigMensajeria } from "../../../src/modulos/mensajeria/aplicacion/dto/config-mensajeria.js";
import type { BarberiaMensajeria } from "../../../src/modulos/mensajeria/aplicacion/puertos/directorio-barberias.js";
import type { RegistroMensajes } from "../../../src/modulos/mensajeria/aplicacion/puertos/registro-mensajes.js";
import type { ReservaParaAviso, ReservasCliente } from "../../../src/modulos/mensajeria/aplicacion/puertos/reservas-cliente.js";
import { EnviadorMensajes } from "../../../src/modulos/mensajeria/aplicacion/servicios/enviador-mensajes.js";
import type { MensajeEntrante } from "../../../src/modulos/mensajeria/dominio/objetos-valor/mensaje-entrante.js";
import type { MensajeSaliente } from "../../../src/modulos/mensajeria/dominio/objetos-valor/mensaje-saliente.js";

const AHORA = new Date("2026-12-15T12:00:00Z");
const RESERVA_ID = "3f2b8c1e-9a4d-4e6f-b1c2-0d9e8f7a6b5c";
const TEL = "+59171234567";

const barberia: BarberiaMensajeria = {
  id: "b1", slug: "demo", nombre: "Barbería Demo", direccion: "Av. Arce", zonaHoraria: "America/La_Paz",
  phoneNumberId: "PNID", temaId: "nocturno", colorPrimario: "#FF6A13",
};

class RegistroFalso implements RegistroMensajes {
  vistos = new Set<string>();
  ultimo: Date | null = null;
  salientes: { telefono: string; mensaje: MensajeSaliente }[] = [];
  async registrarEntrante(_b: string, m: MensajeEntrante) {
    if (this.vistos.has(m.waMessageId)) return false;
    this.vistos.add(m.waMessageId);
    this.ultimo = m.recibidoEn;
    return true;
  }
  async registrarSaliente(_b: string, telefono: string, _id: string | null, mensaje: MensajeSaliente) { this.salientes.push({ telefono, mensaje }); }
  async ultimoEntrante() { return this.ultimo; }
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

function deps() {
  const enviador = new EnviadorMensajes(
    { enviar: async (_p, para, mensaje) => { enviados.push({ para, mensaje }); return { waMessageId: "w" }; } },
    registro,
  );
  const directorio = {
    porId: async (id: string) => (id === barberia.id ? barberia : null),
    porPhoneNumberId: async (id: string) => (id === barberia.phoneNumberId ? barberia : null),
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
    nombreCliente: "Andrés", servicio: "Corte", barbero: "Mateo", precioTexto: "Bs 45",
  };
  enviados = [];
  programados = [];
  fallarTarjeta = false;
  config = { urlFrontend: "http://localhost:5173/", horasRecordatorio: 2, plantillas: { idioma: "es", confirmacion: null, recordatorio: null, cancelacion: null } };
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

  it("si la reserva ya no se puede cambiar, lo explica", async () => {
    reservas.rechazar = true;
    expect(await atender().ejecutar(mensaje({ tipo: "boton", botonId: `confirmar:${RESERVA_ID}` }))).toBe("reserva-no-modificable");
  });
});

describe("aviso de reserva creada", () => {
  const notificar = () => {
    const d = deps();
    return new NotificarReservaCreada({
      ...d, reservas, registro, config,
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
