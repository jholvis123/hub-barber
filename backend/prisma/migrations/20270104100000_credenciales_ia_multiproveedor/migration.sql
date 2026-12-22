BEGIN;

CREATE TABLE "credenciales_ia_whatsapp" (
    "barberia_id" UUID NOT NULL,
    "proveedor" TEXT NOT NULL,
    "modelo" TEXT NOT NULL,
    "clave_cifrada" TEXT,
    "cuenta_id" TEXT,
    "verificada" BOOLEAN NOT NULL DEFAULT false,
    "datos_reales" BOOLEAN NOT NULL DEFAULT false,
    "ultima_prueba" TIMESTAMP(3),
    "bloqueo_hasta" TIMESTAMP(3),
    "ultimo_error" TEXT,
    CONSTRAINT "credenciales_ia_whatsapp_pkey" PRIMARY KEY ("barberia_id", "proveedor"),
    CONSTRAINT "credenciales_ia_whatsapp_barberia_id_fkey" FOREIGN KEY ("barberia_id")
      REFERENCES "configuraciones_ia_whatsapp"("barberia_id") ON DELETE CASCADE ON UPDATE CASCADE
);

INSERT INTO "credenciales_ia_whatsapp" ("barberia_id", "proveedor", "modelo", "clave_cifrada", "verificada", "datos_reales", "ultima_prueba", "bloqueo_hasta")
SELECT "barberia_id", "proveedor",
  CASE "proveedor" WHEN 'gemini' THEN 'gemini-3.5-flash-lite' WHEN 'openai' THEN 'gpt-6-luna'
    WHEN 'deepseek' THEN 'deepseek-flash' ELSE 'desconocido' END,
  "clave_cifrada", "verificada", "datos_reales", "ultima_prueba", "bloqueo_hasta"
FROM "configuraciones_ia_whatsapp"
WHERE "proveedor" <> 'reglas' OR "clave_cifrada" IS NOT NULL;

ALTER TABLE "configuraciones_ia_whatsapp"
  DROP COLUMN "clave_cifrada", DROP COLUMN "verificada", DROP COLUMN "datos_reales",
  DROP COLUMN "ultima_prueba", DROP COLUMN "bloqueo_hasta";

ALTER TABLE "consumo_ia_whatsapp" ADD COLUMN "modelo" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "exitos" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "consumo_ia_whatsapp" DROP CONSTRAINT IF EXISTS "consumo_ia_whatsapp_proveedor_check";
ALTER TABLE "consumo_ia_whatsapp" ADD CONSTRAINT "consumo_ia_whatsapp_proveedor_check"
  CHECK ("proveedor" IN ('gemini', 'openai', 'deepseek', 'anthropic', 'groq', 'cloudflare', 'openrouter', 'ollama'));
ALTER TABLE "consumo_ia_whatsapp" DROP CONSTRAINT "consumo_ia_whatsapp_pkey",
  ADD CONSTRAINT "consumo_ia_whatsapp_pkey" PRIMARY KEY ("barberia_id", "dia", "proveedor", "modelo");

COMMIT;
