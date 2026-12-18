-- Pagos al equipo: devoluciones, cierres de periodo y liquidaciones.

-- CreateTable
CREATE TABLE "devoluciones" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "cobro_id" UUID NOT NULL,
    "barbero_id" UUID NOT NULL,
    "monto_centavos" INTEGER NOT NULL,
    "culpa_barbero" BOOLEAN NOT NULL,
    "comision_perdida_centavos" INTEGER NOT NULL DEFAULT 0,
    "metodo" TEXT NOT NULL,
    "salida_id" UUID,
    "nota" TEXT,
    "registrado_por_id" UUID,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "liquidacion_id" UUID,

    CONSTRAINT "devoluciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cierres_periodo" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "periodo" TEXT NOT NULL,
    "desde" TIMESTAMP(3) NOT NULL,
    "hasta" TIMESTAMP(3) NOT NULL,
    "cerrado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cerrado_por_id" UUID,

    CONSTRAINT "cierres_periodo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "liquidaciones" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "cierre_id" UUID NOT NULL,
    "barbero_id" UUID NOT NULL,
    "acuerdo_texto" TEXT NOT NULL,
    "servicios" INTEGER NOT NULL DEFAULT 0,
    "faltas" INTEGER NOT NULL DEFAULT 0,
    "sueldo_centavos" INTEGER NOT NULL DEFAULT 0,
    "faltas_centavos" INTEGER NOT NULL DEFAULT 0,
    "comisiones_centavos" INTEGER NOT NULL DEFAULT 0,
    "devoluciones_centavos" INTEGER NOT NULL DEFAULT 0,
    "adelantos_centavos" INTEGER NOT NULL DEFAULT 0,
    "saldo_anterior_centavos" INTEGER NOT NULL DEFAULT 0,
    "total_centavos" INTEGER NOT NULL,
    "lineas" JSONB NOT NULL DEFAULT '[]',
    "pagada_en" TIMESTAMP(3),
    "pagada_por_id" UUID,
    "metodo_pago" TEXT,

    CONSTRAINT "liquidaciones_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "cobros" ADD COLUMN "liquidacion_id" UUID;
ALTER TABLE "salidas_caja" ADD COLUMN "liquidacion_id" UUID;

-- CreateIndex
CREATE UNIQUE INDEX "devoluciones_salida_id_key" ON "devoluciones"("salida_id");
CREATE INDEX "devoluciones_cobro_id_idx" ON "devoluciones"("cobro_id");
CREATE INDEX "devoluciones_barberia_id_creado_en_idx" ON "devoluciones"("barberia_id", "creado_en");
CREATE UNIQUE INDEX "cierres_periodo_barberia_id_desde_key" ON "cierres_periodo"("barberia_id", "desde");
CREATE UNIQUE INDEX "liquidaciones_cierre_id_barbero_id_key" ON "liquidaciones"("cierre_id", "barbero_id");
CREATE INDEX "liquidaciones_barbero_id_cierre_id_idx" ON "liquidaciones"("barbero_id", "cierre_id");

-- Montos válidos.
ALTER TABLE "devoluciones" ADD CONSTRAINT "devoluciones_montos_check" CHECK ("monto_centavos" > 0 AND "comision_perdida_centavos" >= 0);
ALTER TABLE "cierres_periodo" ADD CONSTRAINT "cierres_periodo_rango_check" CHECK ("hasta" > "desde");
ALTER TABLE "liquidaciones" ADD CONSTRAINT "liquidaciones_montos_check" CHECK ("faltas" >= 0 AND "servicios" >= 0 AND "saldo_anterior_centavos" <= 0);

-- AddForeignKey
ALTER TABLE "devoluciones" ADD CONSTRAINT "devoluciones_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "devoluciones" ADD CONSTRAINT "devoluciones_cobro_id_fkey" FOREIGN KEY ("cobro_id") REFERENCES "cobros"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "devoluciones" ADD CONSTRAINT "devoluciones_barbero_id_fkey" FOREIGN KEY ("barbero_id") REFERENCES "barberos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "devoluciones" ADD CONSTRAINT "devoluciones_salida_id_fkey" FOREIGN KEY ("salida_id") REFERENCES "salidas_caja"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "devoluciones" ADD CONSTRAINT "devoluciones_liquidacion_id_fkey" FOREIGN KEY ("liquidacion_id") REFERENCES "liquidaciones"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "cierres_periodo" ADD CONSTRAINT "cierres_periodo_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "liquidaciones" ADD CONSTRAINT "liquidaciones_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "liquidaciones" ADD CONSTRAINT "liquidaciones_cierre_id_fkey" FOREIGN KEY ("cierre_id") REFERENCES "cierres_periodo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "liquidaciones" ADD CONSTRAINT "liquidaciones_barbero_id_fkey" FOREIGN KEY ("barbero_id") REFERENCES "barberos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_liquidacion_id_fkey" FOREIGN KEY ("liquidacion_id") REFERENCES "liquidaciones"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "salidas_caja" ADD CONSTRAINT "salidas_caja_liquidacion_id_fkey" FOREIGN KEY ("liquidacion_id") REFERENCES "liquidaciones"("id") ON DELETE SET NULL ON UPDATE CASCADE;

