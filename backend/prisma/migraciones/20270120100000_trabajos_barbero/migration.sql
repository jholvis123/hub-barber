-- Portafolio: fotos de los trabajos de cada barbero o estilista.
CREATE TABLE "trabajos_barbero" (
    "id" UUID NOT NULL,
    "barbero_id" UUID NOT NULL,
    "imagen" TEXT NOT NULL,
    "titulo" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trabajos_barbero_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "trabajos_barbero_barbero_id_orden_idx" ON "trabajos_barbero"("barbero_id", "orden");

ALTER TABLE "trabajos_barbero" ADD CONSTRAINT "trabajos_barbero_barbero_id_fkey" FOREIGN KEY ("barbero_id") REFERENCES "barberos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
