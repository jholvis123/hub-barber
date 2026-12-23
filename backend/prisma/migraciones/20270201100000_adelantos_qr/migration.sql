-- Adelanto de las citas con el QR del banco: el cliente manda el comprobante y el admin lo verifica.
ALTER TABLE "cobros" ADD COLUMN "adelanto_centavos" INTEGER NOT NULL DEFAULT 0;

CREATE TABLE "cuentas_cobro" (
    "barberia_id" UUID NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT false,
    "porcentaje" INTEGER NOT NULL DEFAULT 50,
    "minutos_plazo" INTEGER NOT NULL DEFAULT 30,
    "qr_clave" TEXT,
    "qr_subido_en" TIMESTAMP(3),
    "qr_vence_en" TIMESTAMP(3),
    "aviso_vencimiento_en" TIMESTAMP(3),
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "cuentas_cobro_pkey" PRIMARY KEY ("barberia_id")
);

CREATE TABLE "pagos_adelanto" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "reserva_id" UUID NOT NULL,
    "monto_centavos" INTEGER NOT NULL,
    "moneda" TEXT NOT NULL,
    "estado" TEXT NOT NULL,
    "vence_en" TIMESTAMP(3) NOT NULL,
    "rechazos" INTEGER NOT NULL DEFAULT 0,
    "comprobante_clave" TEXT,
    "comprobante_en" TIMESTAMP(3),
    "revisado_en" TIMESTAMP(3),
    "revisado_por_id" UUID,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pagos_adelanto_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "pagos_adelanto_reserva_id_key" ON "pagos_adelanto"("reserva_id");
CREATE INDEX "pagos_adelanto_barberia_id_estado_idx" ON "pagos_adelanto"("barberia_id", "estado");

ALTER TABLE "cuentas_cobro" ADD CONSTRAINT "cuentas_cobro_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pagos_adelanto" ADD CONSTRAINT "pagos_adelanto_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pagos_adelanto" ADD CONSTRAINT "pagos_adelanto_reserva_id_fkey" FOREIGN KEY ("reserva_id") REFERENCES "reservas"("id") ON DELETE CASCADE ON UPDATE CASCADE;
