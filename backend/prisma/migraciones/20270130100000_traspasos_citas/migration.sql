-- El barbero que no viene le pide a otro que tome sus citas de un día.
CREATE TABLE "traspasos_citas" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "barbero_origen_id" UUID NOT NULL,
    "barbero_destino_id" UUID NOT NULL,
    "fecha" TEXT NOT NULL,
    "motivo" TEXT NOT NULL,
    "estado" TEXT NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondido_en" TIMESTAMP(3),

    CONSTRAINT "traspasos_citas_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "traspasos_citas_barberia_id_barbero_origen_id_fecha_idx" ON "traspasos_citas"("barberia_id", "barbero_origen_id", "fecha");
CREATE INDEX "traspasos_citas_barberia_id_barbero_destino_id_estado_idx" ON "traspasos_citas"("barberia_id", "barbero_destino_id", "estado");

-- Un solo pedido pendiente por barbero y día: tocar dos veces no le pregunta a dos barberos a la vez.
CREATE UNIQUE INDEX "traspasos_citas_uno_pendiente" ON "traspasos_citas"("barberia_id", "barbero_origen_id", "fecha") WHERE "estado" = 'pendiente';

ALTER TABLE "traspasos_citas" ADD CONSTRAINT "traspasos_citas_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
