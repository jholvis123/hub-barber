import { describe, expect, it, vi } from "vitest";
import { enlacesRedes, leerFicha } from "../../../src/domain/guion-bot/ficha-bot.js";
import { fraseFija, fraseSegura, InvitarRedes, type DependenciasInvitarRedes } from "../../../src/application/bot-whatsapp/casos/invitar-redes.js";
import type { BarberiaMensajeria } from "../../../src/application/bot-whatsapp/puertos/directorio-barberias.js";
import type { ReservaParaAviso } from "../../../src/application/bot-whatsapp/puertos/reservas-cliente.js";
import type { MensajeSaliente } from "../../../src/application/bot-whatsapp/mensajes/mensaje-saliente.js";
import type { EnviadorMensajes } from "../../../src/application/bot-whatsapp/casos/enviador-mensajes.js";

const AHORA = new Date("2026-12-24T15:00:00Z");
const barberia: BarberiaMensajeria = {
  id: "b1", slug: "la-esquina", nombre: "La Esquina", direccion: null, zonaHoraria: "America/La_Paz",
  phoneNumberId: "pn1", temaId: "nocturno", colorPrimario: null,
};
const reserva: ReservaParaAviso = {
  id: "r1", estado: "CONFIRMADA", inicio: new Date("2026-12-26T14:00:00Z"), telefono: "+59170000000",
  nombreCliente: "Carlos Rojas", servicio: "Corte clásico", barberoId: "x", barbero: "Leo", precioTexto: "Bs 50",
};
const redes = { instagram: "@la.esquina", tiktok: "laesquina", facebook: "https://www.facebook.com/laesquinabarber" };

function armar(cambios: Partial<{ ficha: object; reserva: Partial<ReservaParaAviso>; ultimo: Date | null; reclamar: boolean;
  redactar: (barberiaId: string, pedido: unknown) => Promise<string | null>; enviar: () => Promise<boolean>;
  tarjeta: DependenciasInvitarRedes["tarjeta"] }> = {}) {
  const enviados: MensajeSaliente[] = [];
  const reclamar = vi.fn(async () => cambios.reclamar ?? true);
  const liberar = vi.fn(async () => {});
  const redactar = vi.fn(cambios.redactar ?? (async () => "¡Carlos, ya tienes tu Corte clásico! Síguenos y entérate de lo nuevo."));
  const d: DependenciasInvitarRedes = {
    directorio: { porId: async () => barberia },
    reservas: { obtener: async () => ({ ...reserva, ...cambios.reserva }) },
    fichas: { leer: async () => ({ barberiaId: "b1", nombre: "La Esquina", direccion: null, referencias: null, ubicacion: false,
      ficha: cambios.ficha ?? { redes } }) },
    invitaciones: { reclamar, liberar, darDeBaja: async () => true },
    registro: { ultimoEntrante: async () => cambios.ultimo === undefined ? new Date(AHORA.getTime() - 60_000) : cambios.ultimo },
    enviador: { enviar: vi.fn(async (_b: BarberiaMensajeria, _t: string, m: MensajeSaliente) => {
      enviados.push(m);
      return cambios.enviar ? cambios.enviar() : true;
    }) } as unknown as EnviadorMensajes,
    reloj: { ahora: () => AHORA },
    redactor: { redactar },
    ...(cambios.tarjeta && { tarjeta: cambios.tarjeta, urlFrontend: "https://reservas.example/" }),
  };
  return { caso: new InvitarRedes(d), enviados, reclamar, liberar, redactar };
}

const texto = (m: MensajeSaliente | undefined) => m?.tipo === "texto" ? m.texto : "";

describe("enlaces de redes", () => {
  it("arma los enlaces desde usuarios o perfiles", () => {
    expect(enlacesRedes(leerFicha({ redes }).redes)).toEqual([
      { red: "instagram", nombre: "Instagram", url: "https://instagram.com/la.esquina" },
      { red: "tiktok", nombre: "TikTok", url: "https://www.tiktok.com/@laesquina" },
      { red: "facebook", nombre: "Facebook", url: "https://www.facebook.com/laesquinabarber" },
    ]);
    expect(enlacesRedes(leerFicha({ redes: { instagram: "https://instagram.com/otro/", tiktok: "https://www.tiktok.com/@tik", facebook: "mipagina" } }).redes)
      .map((e) => e.url)).toEqual(["https://instagram.com/otro", "https://www.tiktok.com/@tik", "https://facebook.com/mipagina"]);
  });

  it("omite lo que no es un perfil válido", () => {
    expect(enlacesRedes(leerFicha({ redes: { instagram: "mi cuenta!!", tiktok: null, facebook: "https://evil.example/facebook.com" } }).redes)).toEqual([]);
  });

  it("el interruptor está activado por defecto", () => {
    expect(leerFicha({}).invitarRedes).toBe(true);
    expect(leerFicha({ invitarRedes: false }).invitarRedes).toBe(false);
  });
});

describe("frase de la IA", () => {
  it("acepta una frase limpia y rechaza enlaces, usuarios o cifras", () => {
    expect(fraseSegura("  «¡Gracias Carlos! Síguenos para ver más cortes.»  ")).toBe("¡Gracias Carlos! Síguenos para ver más cortes.");
    expect(fraseSegura("Síguenos en https://evil.example")).toBeNull();
    expect(fraseSegura("Síguenos en @otra_cuenta")).toBeNull();
    expect(fraseSegura("Llama al 70012345 para promos")).toBeNull();
    expect(fraseSegura("Visita barberia.com ya")).toBeNull();
    expect(fraseSegura("ok")).toBeNull();
    expect(fraseSegura("a".repeat(250))).toBeNull();
  });

  it("el texto fijo usa el primer nombre", () => {
    expect(fraseFija("Carlos Rojas")).toContain("Carlos!");
    expect(fraseFija(null)).toMatch(/^¡Gracias por reservar! Síguenos/);
  });
});

describe("invitar a seguir las redes", () => {
  it("envía la frase de la IA con los enlaces que arma el sistema", async () => {
    const { caso, enviados, redactar } = armar();
    expect(await caso.ejecutar({ barberiaId: "b1", reservaId: "r1" })).toEqual({ resultado: "enviado" });
    const t = texto(enviados[0]);
    expect(t).toContain("¡Carlos, ya tienes tu Corte clásico!");
    expect(t).toContain("• Instagram: https://instagram.com/la.esquina");
    expect(t).toContain("• TikTok: https://www.tiktok.com/@laesquina");
    expect(t).toContain("• Facebook: https://www.facebook.com/laesquinabarber");
    const pedido = (redactar.mock.calls[0] as unknown[])[1] as { datos: Record<string, unknown> };
    expect(pedido.datos).toMatchObject({ cliente: "Carlos", servicio: "Corte clásico", redes: ["Instagram", "TikTok", "Facebook"] });
  });

  it("nunca toma enlaces de la IA: si los escribe, va el texto fijo", async () => {
    const { caso, enviados } = armar({ redactar: async () => "Síguenos en https://estafa.example" });
    await caso.ejecutar({ barberiaId: "b1", reservaId: "r1" });
    expect(texto(enviados[0])).not.toContain("estafa");
    expect(texto(enviados[0])).toContain(fraseFija("Carlos Rojas"));
  });

  it("si la IA falla o no está, envía el texto fijo", async () => {
    for (const redactar of [async () => null, async () => { throw new Error("caída"); }]) {
      const { caso, enviados } = armar({ redactar });
      expect((await caso.ejecutar({ barberiaId: "b1", reservaId: "r1" })).resultado).toBe("enviado");
      expect(texto(enviados[0])).toContain("Síguenos en nuestras redes sociales");
    }
  });

  it("como mucho una vez cada 30 días", async () => {
    const { caso, enviados, reclamar, redactar } = armar({ reclamar: false });
    expect(await caso.ejecutar({ barberiaId: "b1", reservaId: "r1" })).toEqual({ resultado: "invitado-hace-poco" });
    expect(enviados).toHaveLength(0);
    expect(redactar).not.toHaveBeenCalled();
    const [, telefono, ahora, desde] = reclamar.mock.calls[0] as unknown as [string, string, Date, Date];
    expect(telefono).toBe("+59170000000");
    expect(ahora.getTime() - desde.getTime()).toBe(30 * 86_400_000);
  });

  it("respeta el interruptor y que haya redes", async () => {
    expect((await armar({ ficha: { redes, invitarRedes: false } }).caso.ejecutar({ barberiaId: "b1", reservaId: "r1" })).resultado)
      .toBe("invitacion-desactivada");
    expect((await armar({ ficha: {} }).caso.ejecutar({ barberiaId: "b1", reservaId: "r1" })).resultado).toBe("sin-redes");
  });

  it("solo con la cita confirmada y dentro de la ventana de 24 h", async () => {
    expect((await armar({ reserva: { estado: "PENDIENTE" } }).caso.ejecutar({ barberiaId: "b1", reservaId: "r1" })).resultado)
      .toBe("reserva-no-confirmada");
    const fuera = armar({ ultimo: new Date(AHORA.getTime() - 25 * 3_600_000) });
    expect((await fuera.caso.ejecutar({ barberiaId: "b1", reservaId: "r1" })).resultado).toBe("fuera-de-ventana");
    expect(fuera.reclamar).not.toHaveBeenCalled();
    expect((await armar({ ultimo: null }).caso.ejecutar({ barberiaId: "b1", reservaId: "r1" })).resultado).toBe("cliente-nunca-escribio");
  });

  it("si el envío falla, libera la marca para la próxima cita", async () => {
    const { caso, liberar } = armar({ enviar: async () => { throw new Error("meta"); } });
    await expect(caso.ejecutar({ barberiaId: "b1", reservaId: "r1" })).rejects.toThrow("meta");
    expect(liberar).toHaveBeenCalledWith("b1", "+59170000000", AHORA);
  });

  it("con la tarjeta: envía la imagen con el diseño de la barbería y un botón a su página de redes", async () => {
    const png = new Uint8Array([137, 80, 78, 71]);
    const renderizarRedes = vi.fn(async () => png);
    const { caso, enviados } = armar({ tarjeta: { renderizarRedes } });
    expect((await caso.ejecutar({ barberiaId: "b1", reservaId: "r1" })).resultado).toBe("enviado");
    expect(renderizarRedes).toHaveBeenCalledWith({ nombreBarberia: "La Esquina", colorPrimario: null, redes: ["instagram", "tiktok", "facebook"] });
    expect(enviados).toEqual([{
      tipo: "enlace", imagen: png, cuerpo: "¡Carlos, ya tienes tu Corte clásico! Síguenos y entérate de lo nuevo.",
      textoBoton: "Ver nuestras redes", url: "https://reservas.example/la-esquina/redes",
    }]);
  });

  it("si la tarjeta no se puede dibujar, manda los enlaces en texto", async () => {
    const { caso, enviados } = armar({ tarjeta: { renderizarRedes: async () => { throw new Error("fuentes"); } } });
    expect((await caso.ejecutar({ barberiaId: "b1", reservaId: "r1" })).resultado).toBe("enviado");
    expect(texto(enviados[0])).toContain("• Instagram: https://instagram.com/la.esquina");
  });
});
