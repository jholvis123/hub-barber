ALTER TABLE "conversaciones_whatsapp" ADD COLUMN "bloqueo_hasta" TIMESTAMP(3);

CREATE TABLE "consumo_ia_whatsapp" (
    "barberia_id" UUID NOT NULL,
    "dia" DATE NOT NULL,
    "proveedor" TEXT NOT NULL,
    "solicitudes" INTEGER NOT NULL DEFAULT 0,
    "fallos" INTEGER NOT NULL DEFAULT 0,
    "entrada" INTEGER NOT NULL DEFAULT 0,
    "salida" INTEGER NOT NULL DEFAULT 0,
    "reservados" INTEGER NOT NULL DEFAULT 0,
    "costo_microusd" BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT "consumo_ia_whatsapp_pkey" PRIMARY KEY ("barberia_id", "dia", "proveedor"),
    CONSTRAINT "consumo_ia_whatsapp_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "consumo_ia_whatsapp_proveedor_check" CHECK ("proveedor" IN ('deepseek', 'openai'))
);
