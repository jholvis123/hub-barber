ALTER TABLE "conexiones_whatsapp"
  ADD COLUMN "token_cifrado" TEXT,
  ADD COLUMN "origen" TEXT NOT NULL DEFAULT 'manual',
  ADD COLUMN "coexistencia" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "intentos_conexion_whatsapp" (
  "estado_hash" TEXT PRIMARY KEY,
  "barberia_id" UUID NOT NULL,
  "sesion_id" UUID NOT NULL,
  "codigo_hash" TEXT UNIQUE,
  "expira_en" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "intentos_conexion_whatsapp_expira_en_idx" ON "intentos_conexion_whatsapp" ("expira_en");
