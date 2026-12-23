-- Propuestas de cambio de barbero cuando el suyo no puede atender.
CREATE TABLE "propuestas_reubicacion" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "reserva_id" UUID NOT NULL,
    "barbero_original_id" UUID NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL,
    "barbero_propuesto_id" UUID,
    "motivo" TEXT NOT NULL,
    "estado" TEXT NOT NULL,
    "telefono" TEXT NOT NULL,
    "creada_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondida_en" TIMESTAMP(3),

    CONSTRAINT "propuestas_reubicacion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "propuestas_reubicacion_barberia_id_reserva_id_idx" ON "propuestas_reubicacion"("barberia_id", "reserva_id");

-- Una sola propuesta abierta por cita: tocar «Avisar y proponer» dos veces no le escribe dos veces al cliente.
CREATE UNIQUE INDEX "propuestas_reubicacion_una_abierta" ON "propuestas_reubicacion"("reserva_id") WHERE "estado" IN ('enviada', 'no_enviada', 'sin_respuesta');

ALTER TABLE "propuestas_reubicacion" ADD CONSTRAINT "propuestas_reubicacion_reserva_id_fkey" FOREIGN KEY ("reserva_id") REFERENCES "reservas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
