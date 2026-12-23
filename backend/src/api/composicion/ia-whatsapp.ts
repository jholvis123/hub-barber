import { diaConsumoIa, InterpretarConLimites } from "../../application/bot-whatsapp/casos/interpretar-con-limites.js";
import type { Reloj } from "../../application/compartido/puertos/reloj.js";
import type { Entorno } from "../../infrastructure/configuracion/entorno.js";
import { InterpretadorDeepSeek, InterpretadorOpenAI } from "../../infrastructure/mensajeria/ia/interpretadores-http.js";
import { registroAdaptadoresIa } from "../../infrastructure/mensajeria/ia/registro-adaptadores.js";
import { IaPorBarberia } from "../../application/bot-whatsapp/casos/ia-por-barberia.js";
import { ConfiguracionIaPrisma } from "../../infrastructure/persistencia/bot-whatsapp/configuracion-ia-prisma.js";
import { CifradoTokenWhatsapp } from "../../infrastructure/persistencia/bot-whatsapp/cifrado-token-whatsapp.js";
import { ConsumoIaPrisma } from "../../infrastructure/persistencia/bot-whatsapp/consumo-ia-prisma.js";
import type { BaseDatos } from "../../infrastructure/persistencia/prisma.js";
import { ProteccionChatWhatsappPrisma } from "../../infrastructure/persistencia/bot-whatsapp/proteccion-chat-whatsapp-prisma.js";
import { MedicionChatPrisma } from "../../infrastructure/persistencia/bot-whatsapp/medicion-chat-prisma.js";
import { MODELOS_VOZ_GROQ } from "../../application/bot-whatsapp/puertos/configuracion-ia.js";
import type { ClaveAtencion } from "../../application/bot-whatsapp/puertos/atencion-whatsapp.js";
import type { TurnoIa } from "../../application/bot-whatsapp/puertos/consumo-ia.js";
import { ErrorProveedorIa } from "../../application/bot-whatsapp/puertos/interpretador-conversacion.js";
import { prepararNotaVoz, transcribirVozGroq } from "../../infrastructure/mensajeria/ia/transcribir-voz-groq.js";
import type { ResultadoNotaVoz } from "../../application/bot-whatsapp/casos/atender-mensaje-entrante.js";

export function componerIaWhatsapp(e: Entorno, db: BaseDatos, reloj: Reloj) {
  const consumo = new ConsumoIaPrisma(db);
  const proteccion = new ProteccionChatWhatsappPrisma(db);
  const medicion = new MedicionChatPrisma(db);
  const limites = { solicitudes: e.WHATSAPP_IA_SOLICITUDES_DIA, tokens: e.WHATSAPP_IA_TOKENS_DIA };
  const config = { timeoutMs: e.WHATSAPP_IA_TIMEOUT_MS, maxEntrada: e.WHATSAPP_IA_MAX_ENTRADA, maxSalida: Math.min(300, e.WHATSAPP_IA_MAX_SALIDA) };
  const baseOllama = e.WHATSAPP_IA_OLLAMA_ORIGEN;
  const configuraciones = new ConfiguracionIaPrisma(db);
  const byok = new IaPorBarberia(configuraciones, consumo, reloj,
    e.WHATSAPP_IA_CLAVE_MAESTRA ? new CifradoTokenWhatsapp(Buffer.from(e.WHATSAPP_IA_CLAVE_MAESTRA, "hex")) : null,
    registroAdaptadoresIa({ ...config, baseOllama, medirContexto: medicion.contexto }),
    e.WHATSAPP_IA_DATOS_REALES, proteccion, medicion, baseOllama);
  const deepseek = e.DEEPSEEK_API_KEY ? {
    adaptador: new InterpretadorDeepSeek({ ...config, clave: e.DEEPSEEK_API_KEY, modelo: e.WHATSAPP_IA_DEEPSEEK_MODELO }),
    tarifaEntrada: e.WHATSAPP_IA_DEEPSEEK_USD_ENTRADA_M, tarifaSalida: e.WHATSAPP_IA_DEEPSEEK_USD_SALIDA_M,
  } : undefined;
  const openai = e.OPENAI_API_KEY ? {
    adaptador: new InterpretadorOpenAI({ ...config, clave: e.OPENAI_API_KEY, modelo: e.WHATSAPP_IA_OPENAI_MODELO }),
    tarifaEntrada: e.WHATSAPP_IA_OPENAI_USD_ENTRADA_M, tarifaSalida: e.WHATSAPP_IA_OPENAI_USD_SALIDA_M,
  } : undefined;
  return {
    byok, proteccion, medicion,
    async transcribir(clave: ClaveAtencion, operacion: string, descargar: () => Promise<Buffer | undefined>, vigente: () => Promise<boolean>): Promise<ResultadoNotaVoz> {
      const id = clave.barberiaId;
      if (!e.WHATSAPP_APP_SECRET) {
        medicion.consultaIa("groq", "", undefined, "voz-webhook-sin-firma");
        return { fallo: "no-disponible" };
      }
      const { cfg, clave: secreto } = await byok.credencialVoz(id);
      const modelo = MODELOS_VOZ_GROQ.find((m) => m === cfg?.modeloVoz) ?? MODELOS_VOZ_GROQ[0];
      const registrar = (error?: string, ms?: number) => medicion.consultaIa("groq", modelo, ms, error);
      if (!secreto || !cfg) {
        registrar(!e.WHATSAPP_IA_DATOS_REALES ? "voz-datos-reales-desactivados" : !cfg?.vozAutorizada ? "voz-sin-aprobacion" : "voz-sin-credencial");
        return { fallo: "no-disponible" };
      }
      const turno: TurnoIa = {
        barberiaId: id, dia: diaConsumoIa(reloj.ahora()), proveedor: "groq", modelo,
        origen: "voz", reservaTokens: 0, cliente: { clave, operacion, limite: cfg.consultasClienteDia },
      };
      if (!await vigente()) return { fallo: "no-disponible" };
      const rechazo = await consumo.reservarConMotivo(turno, {
        solicitudes: cfg.audiosDia, tokens: 0, mes: { solicitudes: cfg.audiosMes, tokens: 0 },
      });
      if (rechazo) {
        registrar(`voz-${rechazo}`);
        return { fallo: rechazo.startsWith("cuota-") ? "cupo" : "no-disponible" };
      }
      let segundosAudio = 0;
      let texto: string | null = null;
      let error: string | undefined = "voz-descarga";
      let msProveedor: number | undefined;
      try {
        const ogg = await medicion.medir("voz-descarga", descargar);
        if (!ogg) return { fallo: "no-entendida" };
        error = "voz-audio-invalido";
        const nota = await medicion.medir("voz-decodificacion", () => prepararNotaVoz(ogg));
        if (!nota) return { fallo: "no-entendida" };
        error = "voz-autorizacion-o-turno-cambio";
        const actual = await byok.credencialVoz(id);
        if (!await vigente() || actual.cfg?.version !== cfg.version || actual.clave !== secreto) return { fallo: "no-disponible" };
        error = "voz-proveedor";
        segundosAudio = Math.ceil(nota.segundos);
        const inicio = performance.now();
        try {
          const resultado = await medicion.medir("proveedor", () => transcribirVozGroq(secreto, nota.wav, modelo));
          texto = resultado && /[\p{L}\p{N}]/u.test(resultado) && [...resultado].length <= cfg.maxCaracteres ? resultado : null;
          error = texto ? undefined : "voz-sin-transcripcion-util";
          return texto ? { texto } : { fallo: "no-entendida" };
        } finally {
          msProveedor = performance.now() - inicio;
        }
      } catch (err) {
        if (err instanceof ErrorProveedorIa) error = `voz-${err.codigo}`;
        else if (err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError")) error = `${error}-timeout`;
        return { fallo: err instanceof ErrorProveedorIa && err.codigo === "429" ? "cupo" : "no-disponible" };
      } finally {
        registrar(error, msProveedor);
        const tarifa = modelo === MODELOS_VOZ_GROQ[0] ? 40_000 : 111_000;
        const costoMicrousd = segundosAudio ? Math.ceil(Math.max(segundosAudio, 10) * tarifa / 3600) : 0;
        await consumo.cerrar(turno, { tokens: { entrada: 0, salida: 0 }, fallo: !texto, costoMicrousd, segundosAudio, error })
          .catch(() => registrar("voz-registro-consumo"));
      }
    },
    async resumen(barberiaId: string) {
      const hoy = diaConsumoIa(reloj.ahora());
      const inicioMes = new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), 1));
      const [dia, mes, seguridad, rendimiento, modelos, vozDia, vozMes] = await Promise.all([
        consumo.resumen(barberiaId, hoy, hoy), consumo.resumen(barberiaId, inicioMes, hoy), proteccion.resumen(barberiaId, inicioMes),
        medicion.resumen(barberiaId, inicioMes), consumo.porModelo(barberiaId, inicioMes, hoy),
        consumo.resumen(barberiaId, hoy, hoy, true), consumo.resumen(barberiaId, inicioMes, hoy, true),
      ]);
      return {
        dia, mes, rendimiento, modelos, voz: { dia: vozDia, mes: vozMes }, seguridad: seguridad.filter(({ motivo }) => !motivo.startsWith("reglas:")),
        motivosReglas: seguridad.filter(({ motivo }) => motivo.startsWith("reglas:"))
          .map(({ motivo, total }) => ({ motivo: motivo.slice("reglas:".length), total })),
      };
    },
    interpretador: new InterpretarConLimites(e.WHATSAPP_IA_PROVEEDOR, { deepseek, openai }, consumo, limites, reloj),
    async consultar(barberiaId: string) {
      const dia = diaConsumoIa(reloj.ahora());
      return {
        dia: dia.toISOString().slice(0, 10), limites, motorPredeterminado: e.WHATSAPP_IA_PROVEEDOR,
        proveedores: {
          deepseek: { disponible: !!deepseek, modelo: e.WHATSAPP_IA_DEEPSEEK_MODELO },
          openai: { disponible: !!openai, modelo: e.WHATSAPP_IA_OPENAI_MODELO },
        },
        consumo: await consumo.consultar(barberiaId, dia),
      };
    },
  };
}
