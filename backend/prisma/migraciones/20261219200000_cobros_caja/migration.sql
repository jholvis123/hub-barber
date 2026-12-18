-- Pagos al equipo: acuerdos, cobros de citas y caja de efectivo.

-- CreateTable
CREATE TABLE "acuerdos_pago" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "barbero_id" UUID NOT NULL,
    "modalidad" TEXT NOT NULL,
    "sueldo_centavos" INTEGER NOT NULL DEFAULT 0,
    "porcentaje" INTEGER NOT NULL DEFAULT 0,
    "porcentajes" JSONB NOT NULL DEFAULT '{}',
    "desde" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creado_por_id" UUID,

    CONSTRAINT "acuerdos_pago_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cajas" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "inicial_centavos" INTEGER NOT NULL,
    "abierta_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "abierta_por_id" UUID,
    "cerrada_en" TIMESTAMP(3),
    "cerrada_por_id" UUID,
    "esperado_centavos" INTEGER,
    "contado_centavos" INTEGER,

    CONSTRAINT "cajas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cobros" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "reserva_id" UUID NOT NULL,
    "barbero_id" UUID NOT NULL,
    "caja_id" UUID,
    "metodo" TEXT NOT NULL,
    "precio_centavos" INTEGER NOT NULL,
    "descuento_centavos" INTEGER NOT NULL DEFAULT 0,
    "descuento_por" TEXT,
    "cobrado_centavos" INTEGER NOT NULL,
    "modalidad" TEXT,
    "porcentaje_comision" INTEGER NOT NULL DEFAULT 0,
    "base_comision_centavos" INTEGER NOT NULL DEFAULT 0,
    "comision_centavos" INTEGER NOT NULL DEFAULT 0,
    "registrado_por_id" UUID,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cobros_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "salidas_caja" (
    "id" UUID NOT NULL,
    "caja_id" UUID NOT NULL,
    "motivo" TEXT NOT NULL,
    "barbero_id" UUID,
    "monto_centavos" INTEGER NOT NULL,
    "nota" TEXT,
    "registrado_por_id" UUID,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "salidas_caja_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "acuerdos_pago_barbero_id_desde_idx" ON "acuerdos_pago"("barbero_id", "desde");
CREATE INDEX "cajas_barberia_id_abierta_en_idx" ON "cajas"("barberia_id", "abierta_en");
CREATE UNIQUE INDEX "cobros_reserva_id_key" ON "cobros"("reserva_id");
CREATE INDEX "cobros_barberia_id_creado_en_idx" ON "cobros"("barberia_id", "creado_en");
CREATE INDEX "cobros_barbero_id_creado_en_idx" ON "cobros"("barbero_id", "creado_en");
CREATE INDEX "salidas_caja_caja_id_idx" ON "salidas_caja"("caja_id");

-- Una sola caja abierta por barbería (Prisma no expresa índices parciales).
CREATE UNIQUE INDEX "cajas_una_abierta_por_barberia" ON "cajas"("barberia_id") WHERE "cerrada_en" IS NULL;

-- Montos siempre positivos y porcentajes válidos.
ALTER TABLE "acuerdos_pago" ADD CONSTRAINT "acuerdos_pago_valores_check" CHECK ("sueldo_centavos" >= 0 AND "porcentaje" BETWEEN 0 AND 100);
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_montos_check" CHECK ("descuento_centavos" >= 0 AND "cobrado_centavos" >= 0 AND "descuento_centavos" <= "precio_centavos" AND "comision_centavos" >= 0);
ALTER TABLE "cajas" ADD CONSTRAINT "cajas_montos_check" CHECK ("inicial_centavos" >= 0 AND ("contado_centavos" IS NULL OR "contado_centavos" >= 0));
ALTER TABLE "salidas_caja" ADD CONSTRAINT "salidas_caja_monto_check" CHECK ("monto_centavos" > 0);

-- AddForeignKey
ALTER TABLE "acuerdos_pago" ADD CONSTRAINT "acuerdos_pago_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "acuerdos_pago" ADD CONSTRAINT "acuerdos_pago_barbero_id_fkey" FOREIGN KEY ("barbero_id") REFERENCES "barberos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cajas" ADD CONSTRAINT "cajas_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_reserva_id_fkey" FOREIGN KEY ("reserva_id") REFERENCES "reservas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_barbero_id_fkey" FOREIGN KEY ("barbero_id") REFERENCES "barberos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "cobros" ADD CONSTRAINT "cobros_caja_id_fkey" FOREIGN KEY ("caja_id") REFERENCES "cajas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "salidas_caja" ADD CONSTRAINT "salidas_caja_caja_id_fkey" FOREIGN KEY ("caja_id") REFERENCES "cajas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "salidas_caja" ADD CONSTRAINT "salidas_caja_barbero_id_fkey" FOREIGN KEY ("barbero_id") REFERENCES "barberos"("id") ON DELETE SET NULL ON UPDATE CASCADE;
