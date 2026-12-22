BEGIN;

ALTER TABLE "barberias" ADD COLUMN "ficha_bot" JSONB NOT NULL DEFAULT '{}';
ALTER TABLE "reservas" ADD COLUMN "foto_referencia" TEXT;

CREATE TABLE "guion_bot" (
  "id" UUID NOT NULL,
  "version" INTEGER NOT NULL,
  "contenido" JSONB NOT NULL DEFAULT '{}',
  "nota" TEXT,
  "autor_id" UUID,
  "publicada_en" TIMESTAMP(3),
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "actualizado_en" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "guion_bot_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "guion_bot_version_key" ON "guion_bot"("version");

CREATE TABLE "preguntas_no_entendidas" (
  "id" UUID NOT NULL,
  "barberia_id" UUID NOT NULL,
  "texto" TEXT NOT NULL,
  "normalizado" TEXT NOT NULL,
  "estado" TEXT NOT NULL DEFAULT 'pendiente',
  "situacion_id" TEXT,
  "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "preguntas_no_entendidas_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "preguntas_no_entendidas_estado_check" CHECK ("estado" IN ('pendiente', 'asignada', 'ignorada'))
);
CREATE INDEX "preguntas_no_entendidas_estado_creado_en_idx" ON "preguntas_no_entendidas"("estado", "creado_en");
CREATE INDEX "preguntas_no_entendidas_normalizado_idx" ON "preguntas_no_entendidas"("normalizado");
ALTER TABLE "preguntas_no_entendidas" ADD CONSTRAINT "preguntas_no_entendidas_barberia_id_fkey"
  FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
