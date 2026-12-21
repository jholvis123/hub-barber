-- Fidelidad: tarjeta de sellos por cliente.

-- CreateTable
CREATE TABLE "movimientos_sello" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "cliente_id" UUID NOT NULL,
    "tipo" TEXT NOT NULL,
    "cantidad" INTEGER NOT NULL,
    "reserva_id" UUID,
    "registrado_por_id" UUID,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "movimientos_sello_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "movimientos_sello_reserva_id_key" ON "movimientos_sello"("reserva_id");

-- CreateIndex
CREATE INDEX "movimientos_sello_cliente_id_creado_en_idx" ON "movimientos_sello"("cliente_id", "creado_en");

-- AddForeignKey
ALTER TABLE "movimientos_sello" ADD CONSTRAINT "movimientos_sello_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_sello" ADD CONSTRAINT "movimientos_sello_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "clientes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "movimientos_sello" ADD CONSTRAINT "movimientos_sello_reserva_id_fkey" FOREIGN KEY ("reserva_id") REFERENCES "reservas"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Sumas de +1, canjes y vencimientos negativos; nunca 0.
ALTER TABLE "movimientos_sello" ADD CONSTRAINT "movimientos_sello_tipo_check" CHECK (
  ("tipo" IN ('visita', 'manual') AND "cantidad" = 1) OR ("tipo" IN ('canje', 'vencido') AND "cantidad" < 0)
);
