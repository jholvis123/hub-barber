ALTER TABLE "configuraciones_ia_whatsapp"
  ADD COLUMN "mensajes_minuto" INTEGER NOT NULL DEFAULT 5 CHECK ("mensajes_minuto" BETWEEN 1 AND 5),
  ADD COLUMN "consultas_cliente_dia" INTEGER NOT NULL DEFAULT 30 CHECK ("consultas_cliente_dia" BETWEEN 1 AND 30),
  ADD COLUMN "max_caracteres" INTEGER NOT NULL DEFAULT 1000 CHECK ("max_caracteres" BETWEEN 100 AND 1000),
  ADD COLUMN "salida_maxima" INTEGER NOT NULL DEFAULT 300 CHECK ("salida_maxima" BETWEEN 64 AND 300),
  ADD COLUMN "memoria_mensajes" INTEGER NOT NULL DEFAULT 10 CHECK ("memoria_mensajes" BETWEEN 0 AND 10),
  ADD COLUMN "pausa_abuso_minutos" INTEGER NOT NULL DEFAULT 15 CHECK ("pausa_abuso_minutos" BETWEEN 1 AND 15);

ALTER TABLE "hilos_whatsapp"
  ADD COLUMN "turnos_recientes" TIMESTAMP(3)[] NOT NULL DEFAULT ARRAY[]::TIMESTAMP(3)[],
  ADD COLUMN "incidentes_recientes" TIMESTAMP(3)[] NOT NULL DEFAULT ARRAY[]::TIMESTAMP(3)[],
  ADD COLUMN "pausa_abuso_hasta" TIMESTAMP(3),
  ADD COLUMN "aviso_limite_en" TIMESTAMP(3),
  ADD COLUMN "procesando_hasta" TIMESTAMP(3),
  ADD COLUMN "operacion_bot" UUID,
  ADD COLUMN "dia_ia" DATE,
  ADD COLUMN "consultas_ia" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "seguridad_ia_whatsapp" (
  "barberia_id" UUID NOT NULL REFERENCES "barberias"("id") ON DELETE CASCADE,
  "dia" DATE NOT NULL,
  "motivo" TEXT NOT NULL,
  "total" INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY ("barberia_id", "dia", "motivo")
);
