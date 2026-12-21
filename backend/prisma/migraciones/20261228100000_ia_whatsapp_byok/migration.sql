CREATE TABLE "configuraciones_ia_whatsapp" (
  "barberia_id" UUID PRIMARY KEY REFERENCES "barberias"("id") ON DELETE CASCADE,
  "version" INTEGER NOT NULL DEFAULT 0,
  "activa" BOOLEAN NOT NULL DEFAULT false,
  "proveedor" TEXT NOT NULL DEFAULT 'reglas',
  "clave_cifrada" TEXT,
  "verificada" BOOLEAN NOT NULL DEFAULT false,
  "datos_reales" BOOLEAN NOT NULL DEFAULT false,
  "ultima_prueba" TIMESTAMP(3),
  "bloqueo_hasta" TIMESTAMP(3),
  "nombre" TEXT NOT NULL DEFAULT '',
  "tono" TEXT NOT NULL DEFAULT 'cercano',
  "saludo" TEXT NOT NULL DEFAULT '',
  "personalidad" TEXT NOT NULL DEFAULT '',
  "longitud" TEXT NOT NULL DEFAULT 'breve',
  "emojis" BOOLEAN NOT NULL DEFAULT false,
  "solicitudes_dia" INTEGER NOT NULL DEFAULT 60,
  "solicitudes_mes" INTEGER NOT NULL DEFAULT 600,
  "tokens_dia" INTEGER NOT NULL DEFAULT 80000,
  "tokens_mes" INTEGER NOT NULL DEFAULT 800000
);

ALTER TABLE "consumo_ia_whatsapp"
  ADD COLUMN "ultimo_error" TEXT,
  ADD COLUMN "ultimo_error_en" TIMESTAMP(3),
  DROP CONSTRAINT "consumo_ia_whatsapp_proveedor_check",
  ADD CONSTRAINT "consumo_ia_whatsapp_proveedor_check" CHECK ("proveedor" IN ('deepseek', 'openai', 'gemini'));
