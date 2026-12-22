import { expect, it } from "vitest";
import { simularConversacionByok } from "../../src/application/bot-whatsapp/casos/simular-conversacion-byok.js";
import { MODELOS_IA } from "../../src/application/bot-whatsapp/puertos/configuracion-ia.js";
import type { InterpretadorConversacion } from "../../src/application/bot-whatsapp/puertos/interpretador-conversacion.js";
import { InterpretadorGemini } from "../../src/infrastructure/mensajeria/ia/interpretadores-http.js";

// Solo recibe una clave de prueba inyectada explícitamente. No abre .env ni la base de datos del negocio.
const clave = process.env.BARBERHUB_TEST_GEMINI_API_KEY;

it.skipIf(!clave)("verifica redacción y significado con Gemini real y un catálogo completamente ficticio", async () => {
  const gemini = new InterpretadorGemini({
    clave: clave!, modelo: MODELOS_IA.gemini, timeoutMs: 10_000, maxEntrada: 6000, maxSalida: 192,
  });
  const consumo = { consultas: 0, tokensEntrada: 0, tokensSalida: 0, sinMedicion: 0, latenciaMs: [] as number[] };
  const interpretador: InterpretadorConversacion = {
    prioritario: true,
    async interpretar(entrada) {
      const preparada = gemini.preparar(entrada);
      if (!preparada) throw new Error("El contexto ficticio superó el límite configurado.");
      consumo.consultas++;
      const t = performance.now();
      const { lectura, tokens } = await preparada.ejecutar();
      consumo.latenciaMs.push(Math.round(performance.now() - t));
      if (tokens) {
        consumo.tokensEntrada += tokens.entrada;
        consumo.tokensSalida += tokens.salida;
      } else consumo.sinMedicion++;
      return { motor: "gemini", lectura };
    },
  };
  const ahora = new Date("2027-01-04T14:00:00Z");
  try {
    const unico = await simularConversacionByok("ficticia", ahora, interpretador, undefined, [
      "¿Qué servicios tienen?", "No tienes otros?", "Solo tienen ese?", "No sé qué tienes que recomendarme.",
    ]);
    const respuestas = unico.turnos.map((t) => t.respuesta);
    expect(respuestas[0]).toMatch(/Corte clásico.*45/i);
    for (const respuesta of respuestas.slice(1, 3)) {
      expect(respuesta).toMatch(/único|solo|no (?:tenemos|hay)/i);
      expect(respuesta).not.toMatch(/Bs\s*45/i);
    }
    expect(respuestas[3]).toMatch(/¿.*(?:estilo|corte|mantener|cambio|prefieres|buscas)/i);
    expect(new Set([respuestas[0], respuestas[1], respuestas[3]]).size).toBe(3);
    expect(unico.turnos.some((t) => t.redaccionIa)).toBe(true);

    const varios = await simularConversacionByok("ficticia", ahora, interpretador, undefined, [
      "¿Qué sale el corte solo tijera?", "y algo mas barato bro?", "Compará el corte solo tijera con el perfilado de barba.",
      "Hacen depilación láser?", "Quiero el corte clásico con Alex mañana a las tres.", "Mejor a las tres y media con el mismo.",
    ], true);
    expect(varios.turnos[0]?.respuesta).toMatch(/65/);
    expect(varios.turnos[1]?.respuesta).toMatch(/30/);
    expect(varios.turnos[2]?.respuesta).toMatch(/65.*30|30.*65/);
    expect(varios.turnos[3]?.respuesta).toMatch(/no (?:tenemos|encuentro|figura)|no figura/i);
    expect(varios.turnos[4]?.respuesta).toContain("15:00");
    expect(varios.turnos[5]?.respuesta).toContain("15:30");
    expect(varios.turnos.every((t) => t.cita === null)).toBe(true);

    const agenda = await simularConversacionByok("agenda-ficticia", ahora, interpretador, undefined, [
      "¿En qué horarios está disponible Alex el miércoles?",
      "Entonces, ¿qué días tienen libres?",
      "Cualquier otro día, cualquier barbero.",
      "Quiero reservar el Corte clásico en la primera cita disponible, con cualquiera.",
      "No, gracias.",
    ], true);
    expect(agenda.turnos[0]?.respuesta).toMatch(/2027-01-06.*Dani/);
    expect(agenda.turnos[1]?.respuesta).toMatch(/\d{4}-\d{2}-\d{2}.*\d{2}:\d{2}/);
    expect(agenda.turnos[2]?.respuesta).not.toMatch(/para qué día/i);
    expect(agenda.turnos[3]?.paso).toBe("confirmar");
    expect(agenda.turnos.every((t) => t.cita === null)).toBe(true);
    expect(consumo.consultas).toBe(unico.turnos.length + varios.turnos.length + agenda.turnos.length - 1);
  } finally {
    // Solo métricas de la prueba: nunca prompts, respuestas crudas ni credenciales.
    console.info("Gemini ficticio:", consumo);
  }
}, 120_000);
