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
    WHATSAPP_VERSION_API: z.string().regex(/^v\d+\.\d+$/, "Usa una versión de Graph API como v25.0").default("v25.0"),
    /** Plantillas aprobadas en Meta para escribir pasadas 24 h (vacío = no usar). */
    WHATSAPP_PLANTILLA_CONFIRMACION: z.string().optional().default(""),
    WHATSAPP_PLANTILLA_RECORDATORIO: z.string().optional().default(""),
    WHATSAPP_PLANTILLA_CANCELACION: z.string().optional().default(""),
    /** Aviso al barbero y al dueño de cada cita nueva, confirmada o cancelada (4 variables). */
    WHATSAPP_PLANTILLA_EQUIPO: z.string().optional().default(""),
    WHATSAPP_PLANTILLA_CIERRE_CAJA: z.string().optional().default(""),
    WHATSAPP_IDIOMA_PLANTILLAS: z.string().default("es"),
    RECORDATORIO_HORAS_ANTES: z.coerce.number().min(0).max(48).default(2),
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
