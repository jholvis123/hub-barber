ALTER TABLE "intentos_conexion_whatsapp"
  ADD COLUMN "autorizacion_cifrada" TEXT,
  ADD COLUMN "procesamiento_hasta" TIMESTAMP(3),
  ADD COLUMN "activaciones" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "intentos_conexion_whatsapp_barberia_id_creado_en_idx"
  ON "intentos_conexion_whatsapp" ("barberia_id", "creado_en");

ALTER TABLE "conexiones_whatsapp" ADD COLUMN "ultima_plantilla_en" TIMESTAMP(3);
