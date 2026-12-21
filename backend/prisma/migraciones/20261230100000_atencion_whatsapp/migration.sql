ALTER TABLE "conexiones_whatsapp"
  ADD COLUMN "coexistencia_aceptada_en" TIMESTAMP(3),
  ADD COLUMN "suspendida_meta_en" TIMESTAMP(3),
  ADD COLUMN "ultimo_evento_meta_en" TIMESTAMP(3),
  ADD COLUMN "sincronizacion_coex" JSONB,
  ADD COLUMN "solicitudes_sync_coex" JSONB;

ALTER TABLE "mensajes_whatsapp"
  ADD COLUMN "origen_atencion" TEXT,
  ADD COLUMN "estado_envio" TEXT,
  ADD COLUMN "evento_en" TIMESTAMP(3);

CREATE TABLE "hilos_whatsapp" (
  "id" UUID PRIMARY KEY,
  "barberia_id" UUID NOT NULL REFERENCES "barberias"("id") ON DELETE CASCADE,
  "phone_number_id" TEXT NOT NULL,
  "destinatario" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "pausa_hasta" TIMESTAMP(3),
  "humana" BOOLEAN NOT NULL DEFAULT false,
  "solicitada" BOOLEAN NOT NULL DEFAULT false,
  "decision_en" TIMESTAMP(3),
  "actividad_en" TIMESTAMP(3) NOT NULL
);

CREATE UNIQUE INDEX "hilos_whatsapp_barberia_id_phone_number_id_destinatario_key"
  ON "hilos_whatsapp" ("barberia_id", "phone_number_id", "destinatario");
CREATE INDEX "hilos_whatsapp_barberia_id_phone_number_id_actividad_en_idx"
  ON "hilos_whatsapp" ("barberia_id", "phone_number_id", "actividad_en");

INSERT INTO "hilos_whatsapp" ("id", "barberia_id", "phone_number_id", "destinatario", "actividad_en")
SELECT gen_random_uuid(), "barberia_id", "phone_number_id", "telefono", max("creado_en")
FROM "mensajes_whatsapp"
WHERE "phone_number_id" IS NOT NULL
GROUP BY "barberia_id", "phone_number_id", "telefono";

CREATE TABLE "entregas_whatsapp" (
  "barberia_id" UUID NOT NULL REFERENCES "barberias"("id") ON DELETE CASCADE,
  "phone_number_id" TEXT NOT NULL,
  "wa_message_id" TEXT NOT NULL,
  "estado" TEXT NOT NULL,
  "orden" INTEGER NOT NULL,
  "codigo" INTEGER,
  PRIMARY KEY ("barberia_id", "phone_number_id", "wa_message_id")
);

CREATE TABLE "identidades_whatsapp" (
  "barberia_id" UUID NOT NULL REFERENCES "barberias"("id") ON DELETE CASCADE,
  "phone_number_id" TEXT NOT NULL,
  "bsuid" TEXT NOT NULL,
  "telefono" TEXT NOT NULL,
  PRIMARY KEY ("barberia_id", "phone_number_id", "bsuid")
);

CREATE TABLE "contactos_coexistencia" (
  "barberia_id" UUID NOT NULL REFERENCES "barberias"("id") ON DELETE CASCADE,
  "phone_number_id" TEXT NOT NULL,
  "identidad" TEXT NOT NULL,
  "nombre" TEXT,
  "cambio_en" TIMESTAMP(3) NOT NULL,
  "eliminado" BOOLEAN NOT NULL DEFAULT false,
  PRIMARY KEY ("barberia_id", "phone_number_id", "identidad")
);
