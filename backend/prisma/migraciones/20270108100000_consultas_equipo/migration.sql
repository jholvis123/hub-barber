-- Consultas al dueño: lo que el bot no entendió se le pregunta por WhatsApp y su respuesta llega al cliente.
BEGIN;

CREATE TABLE "consultas_equipo" (
  "id" UUID NOT NULL,
  "barberia_id" UUID NOT NULL,
  "numero" INTEGER NOT NULL,
  "phone_number_id" TEXT NOT NULL,
  "cliente" TEXT NOT NULL,
  "nombre_cliente" TEXT,
  "pregunta" TEXT NOT NULL,
  "dueno" TEXT NOT NULL,
  "wa_aviso" TEXT,
  "estado" TEXT NOT NULL DEFAULT 'abierta',
  "respuesta" TEXT,
  "demora_avisada_en" TIMESTAMP(3),
  "respondida_en" TIMESTAMP(3),
  "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "consultas_equipo_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "consultas_equipo_estado_check" CHECK ("estado" IN ('abierta', 'respondida', 'persona'))
);
CREATE UNIQUE INDEX "consultas_equipo_barberia_id_numero_key" ON "consultas_equipo"("barberia_id", "numero");
CREATE INDEX "consultas_equipo_barberia_id_wa_aviso_idx" ON "consultas_equipo"("barberia_id", "wa_aviso");
CREATE INDEX "consultas_equipo_barberia_id_cliente_creada_en_idx" ON "consultas_equipo"("barberia_id", "cliente", "creada_en");
ALTER TABLE "consultas_equipo" ADD CONSTRAINT "consultas_equipo_barberia_id_fkey"
  FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

COMMIT;
