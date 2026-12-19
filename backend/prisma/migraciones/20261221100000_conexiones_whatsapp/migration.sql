CREATE TABLE "conexiones_whatsapp" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "phone_number_id" TEXT,
    "waba_id" TEXT,
    "numero" TEXT,
    "expira_en" TIMESTAMP(3),
    "verificada_en" TIMESTAMP(3),
    "revocada_en" TIMESTAMP(3),
    "ajustes" JSONB NOT NULL DEFAULT '{}',
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "conexiones_whatsapp_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "conexiones_whatsapp_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "conexiones_whatsapp_barberia_id_key" ON "conexiones_whatsapp"("barberia_id");
CREATE UNIQUE INDEX "conexiones_whatsapp_phone_number_id_key" ON "conexiones_whatsapp"("phone_number_id");

CREATE TABLE "conversaciones_whatsapp" (
    "barberia_id" UUID NOT NULL,
    "canal" TEXT NOT NULL,
    "interlocutor" TEXT NOT NULL,
    "estado" JSONB NOT NULL,
    "actualizado_en" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "conversaciones_whatsapp_pkey" PRIMARY KEY ("barberia_id", "canal", "interlocutor"),
    CONSTRAINT "conversaciones_whatsapp_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

ALTER TABLE "mensajes_whatsapp" ADD COLUMN "phone_number_id" TEXT;
CREATE INDEX "mensajes_whatsapp_ventana_numero_idx" ON "mensajes_whatsapp"("barberia_id", "phone_number_id", "telefono", "creado_en");
