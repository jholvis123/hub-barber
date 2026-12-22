BEGIN;

ALTER TABLE "configuraciones_ia_whatsapp" ADD COLUMN "modelo_activo" TEXT;
UPDATE "configuraciones_ia_whatsapp" AS configuracion SET "modelo_activo" = credencial."modelo"
  FROM "credenciales_ia_whatsapp" AS credencial
  WHERE configuracion."barberia_id" = credencial."barberia_id" AND configuracion."proveedor" = credencial."proveedor";

ALTER TABLE "consumo_ia_whatsapp" ADD COLUMN "origen" TEXT NOT NULL DEFAULT 'historico';
ALTER TABLE "consumo_ia_whatsapp" ADD CONSTRAINT "consumo_ia_whatsapp_origen_check"
  CHECK ("origen" IN ('historico', 'verificacion', 'simulacion', 'whatsapp'));
ALTER TABLE "consumo_ia_whatsapp" DROP CONSTRAINT "consumo_ia_whatsapp_pkey",
  ADD CONSTRAINT "consumo_ia_whatsapp_pkey" PRIMARY KEY ("barberia_id", "dia", "proveedor", "modelo", "origen");

ALTER TABLE "latencia_chat_whatsapp" ADD COLUMN "ultima_respuesta_en" TIMESTAMP(3);

COMMIT;
