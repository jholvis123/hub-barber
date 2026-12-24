import { z } from "zod";

/** Variables de entorno validadas al arrancar. */
const esquemaEntorno = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PUERTO: z.coerce.number().int().positive().default(3000),
    HOST: z.string().default("0.0.0.0"),
    NIVEL_LOG: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),

    DATABASE_URL: z.string().startsWith("postgresql://"),
    URL_FRONTEND: z.url(),
    /** Dirección del panel de administración (para CORS con cookies). */
    URL_PANEL_ADMIN: z.url().default("http://localhost:5174"),
    /** true si hay un proxy delante (Nginx, Cloudflare): así se ve la IP real del cliente. */
    CONFIAR_PROXY: z.stringbool().default(false),
    /** Prefijo público de fotos y archivos. */
    URL_ARCHIVOS: z.string().default("/archivos"),
    SECRETO_ENLACES: z.string().min(32, "SECRETO_ENLACES debe tener al menos 32 caracteres"),

    /** Vacío = modo simulado: los mensajes se muestran en el log en vez de enviarse. */
    WHATSAPP_TOKEN: z.string().optional().default(""),
    /** Única barbería autorizada a usar el token global de transición. */
    WHATSAPP_LEGACY_BARBERIA_ID: z.union([z.uuid(), z.literal("")]).default(""),
    WHATSAPP_TOKEN_VERIFICACION: z.string().optional().default(""),
    /** "App Secret" de la app de Meta: verifica que los webhooks vienen de Meta. */
    WHATSAPP_APP_SECRET: z.string().optional().default(""),
    WHATSAPP_SIGNUP_HABILITADO: z.stringbool().default(false),
    WHATSAPP_COEXISTENCIA_HABILITADA: z.stringbool().default(false),
    WHATSAPP_SIGNUP_APP_ID: z.string().regex(/^(?:\d{5,32})?$/).default(""),
    WHATSAPP_SIGNUP_CONFIG_ID: z.string().regex(/^(?:\d{5,32})?$/).default(""),
    WHATSAPP_SIGNUP_TOKEN_DEPURACION: z.string().default(""),
    WHATSAPP_SIGNUP_CLAVE: z.string().regex(/^(?:[a-fA-F0-9]{64})?$/).default(""),
    WHATSAPP_SIGNUP_CLAVE_ANTERIOR: z.string().regex(/^(?:[a-fA-F0-9]{64})?$/).default(""),
    WHATSAPP_VERSION_API: z.string().regex(/^v\d+\.\d+$/, "Usa una versión de Graph API como v25.0").default("v25.0"),
    /** Plantillas aprobadas en Meta para escribir pasadas 24 h (vacío = no usar). */
    WHATSAPP_PLANTILLA_CONFIRMACION: z.string().optional().default(""),
    WHATSAPP_PLANTILLA_RECORDATORIO: z.string().optional().default(""),
    WHATSAPP_PLANTILLA_CANCELACION: z.string().optional().default(""),
    /** Aviso al barbero y al dueño de cada cita nueva, confirmada o cancelada (4 variables). */
    WHATSAPP_PLANTILLA_EQUIPO: z.string().optional().default(""),
    WHATSAPP_PLANTILLA_CIERRE_CAJA: z.string().optional().default(""),
    WHATSAPP_PLANTILLA_SELLOS: z.string().optional().default(""),
    WHATSAPP_PLANTILLA_REDES: z.string().optional().default(""),
    WHATSAPP_IDIOMA_PLANTILLAS: z.string().default("es"),
    RECORDATORIO_HORAS_ANTES: z.coerce.number().min(0).max(48).default(2),
    WHATSAPP_IA_PROVEEDOR: z.enum(["reglas", "deepseek", "openai"]).default("reglas"),
    WHATSAPP_IA_CLAVE_MAESTRA: z.string().trim().regex(/^(?:[a-f0-9]{64})?$/i).default(""),
    WHATSAPP_IA_DATOS_REALES: z.stringbool().default(false),
    WHATSAPP_IA_DEEPSEEK_MODELO: z.string().trim().min(1).default("deepseek-flash"),
    WHATSAPP_IA_OPENAI_MODELO: z.string().trim().min(1).default("gpt-6-luna"),
    DEEPSEEK_API_KEY: z.string().trim().default(""),
    OPENAI_API_KEY: z.string().trim().default(""),
    WHATSAPP_IA_MAX_ENTRADA: z.coerce.number().int().min(256).max(16_384).default(6000),
    WHATSAPP_IA_MAX_SALIDA: z.coerce.number().int().min(64).max(1024).default(192),
    WHATSAPP_IA_TIMEOUT_MS: z.coerce.number().int().min(100).max(12_000).default(6000),
    WHATSAPP_IA_OLLAMA_ORIGEN: z.url().refine((valor) => {
      const url = new URL(valor);
      if (url.username || url.password || url.search || url.hash || url.pathname !== "/") return false;
      if (url.protocol === "https:") return url.hostname !== "ollama.com" && !url.hostname.endsWith(".ollama.com");
      return url.protocol === "http:" && url.hostname === "127.0.0.1";
    }).transform((valor) => new URL(valor).origin).optional(),
    WHATSAPP_HORIZONTE_AGENDA_DIAS: z.coerce.number().int().min(1).max(14).default(7),
    WHATSAPP_IA_SOLICITUDES_DIA: z.coerce.number().int().min(0).max(10_000).default(60),
    WHATSAPP_IA_TOKENS_DIA: z.coerce.number().int().min(0).max(200_000_000).default(100_000),
    WHATSAPP_IA_DEEPSEEK_USD_ENTRADA_M: z.coerce.number().min(0).max(1000).default(0.3),
    WHATSAPP_IA_DEEPSEEK_USD_SALIDA_M: z.coerce.number().min(0).max(1000).default(1.2),
    WHATSAPP_IA_OPENAI_USD_ENTRADA_M: z.coerce.number().min(0).max(1000).default(0.1),
    WHATSAPP_IA_OPENAI_USD_SALIDA_M: z.coerce.number().min(0).max(1000).default(0.5),
    /** Permite producción con WhatsApp simulado (solo pruebas). */
    PERMITIR_WHATSAPP_SIMULADO: z.stringbool().default(false),
  })
  .superRefine((e, ctx) => {
    // En producción, WhatsApp real y webhooks firmados son obligatorios.
    if (e.NODE_ENV !== "production" || e.PERMITIR_WHATSAPP_SIMULADO) return;
    for (const clave of ["WHATSAPP_TOKEN_VERIFICACION", "WHATSAPP_APP_SECRET"] as const) {
      if (!e[clave]) ctx.addIssue({ code: "custom", path: [clave], message: "obligatorio en producción" });
    }
  });

export type Entorno = z.infer<typeof esquemaEntorno>;

export function cargarEntorno(fuente: NodeJS.ProcessEnv = process.env): Entorno {
  // Railway (y otros) asignan el puerto en PORT y envían el tráfico ahí: si existe, manda sobre PUERTO.
  const resultado = esquemaEntorno.safeParse({ ...fuente, PUERTO: fuente.PORT || fuente.PUERTO });
  if (!resultado.success) {
    const detalle = resultado.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(`Variables de entorno inválidas:\n${detalle}`);
  }
  return resultado.data;
}
