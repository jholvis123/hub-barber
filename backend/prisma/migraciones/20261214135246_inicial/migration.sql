-- CreateEnum
CREATE TYPE "estado_reserva" AS ENUM ('PENDIENTE', 'CONFIRMADA', 'CANCELADA', 'COMPLETADA', 'NO_ASISTIO');

-- CreateEnum
CREATE TYPE "direccion_mensaje" AS ENUM ('ENTRANTE', 'SALIENTE');

-- CreateTable
CREATE TABLE "barberias" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "direccion" TEXT,
    "zona_horaria" TEXT NOT NULL DEFAULT 'America/La_Paz',
    "moneda" TEXT NOT NULL DEFAULT 'BOB',
    "tema_id" TEXT NOT NULL DEFAULT 'base',
    "marca" JSONB NOT NULL DEFAULT '{}',
    "pasos_reserva" TEXT[] DEFAULT ARRAY['barbero', 'servicio', 'hora']::TEXT[],
    "whatsapp_phone_number_id" TEXT,
    "whatsapp_numero" TEXT,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "barberias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "barberos" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "especialidad" TEXT,
    "foto_url" TEXT,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "barberos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "servicios" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "precio_centavos" INTEGER NOT NULL,
    "duracion_min" INTEGER NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 0,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "servicios_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "barberos_servicios" (
    "barbero_id" UUID NOT NULL,
    "servicio_id" UUID NOT NULL,

    CONSTRAINT "barberos_servicios_pkey" PRIMARY KEY ("barbero_id","servicio_id")
);

-- CreateTable
CREATE TABLE "horarios_laborales" (
    "id" UUID NOT NULL,
    "barbero_id" UUID NOT NULL,
    "dia_semana" INTEGER NOT NULL,
    "inicio_min" INTEGER NOT NULL,
    "fin_min" INTEGER NOT NULL,

    CONSTRAINT "horarios_laborales_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bloqueos" (
    "id" UUID NOT NULL,
    "barbero_id" UUID NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL,
    "fin" TIMESTAMP(3) NOT NULL,
    "motivo" TEXT,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bloqueos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clientes" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "telefono" TEXT NOT NULL,
    "nombre" TEXT,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "clientes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservas" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "barbero_id" UUID NOT NULL,
    "cliente_id" UUID NOT NULL,
    "servicio_id" UUID NOT NULL,
    "inicio" TIMESTAMP(3) NOT NULL,
    "fin" TIMESTAMP(3) NOT NULL,
    "precio_centavos" INTEGER NOT NULL,
    "estado" "estado_reserva" NOT NULL DEFAULT 'PENDIENTE',
    "notas" TEXT,
    "confirmada_en" TIMESTAMP(3),
    "cancelada_en" TIMESTAMP(3),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reservas_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mensajes_whatsapp" (
    "id" UUID NOT NULL,
    "barberia_id" UUID NOT NULL,
    "direccion" "direccion_mensaje" NOT NULL,
    "wa_message_id" TEXT,
    "telefono" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "contenido" JSONB NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mensajes_whatsapp_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "barberias_slug_key" ON "barberias"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "barberias_whatsapp_phone_number_id_key" ON "barberias"("whatsapp_phone_number_id");

-- CreateIndex
CREATE INDEX "barberos_barberia_id_activo_orden_idx" ON "barberos"("barberia_id", "activo", "orden");

-- CreateIndex
CREATE INDEX "servicios_barberia_id_activo_orden_idx" ON "servicios"("barberia_id", "activo", "orden");

-- CreateIndex
CREATE INDEX "horarios_laborales_barbero_id_dia_semana_idx" ON "horarios_laborales"("barbero_id", "dia_semana");

-- CreateIndex
CREATE INDEX "bloqueos_barbero_id_inicio_idx" ON "bloqueos"("barbero_id", "inicio");

-- CreateIndex
CREATE UNIQUE INDEX "clientes_barberia_id_telefono_key" ON "clientes"("barberia_id", "telefono");

-- CreateIndex
CREATE INDEX "reservas_barbero_id_inicio_idx" ON "reservas"("barbero_id", "inicio");

-- CreateIndex
CREATE INDEX "reservas_barberia_id_inicio_idx" ON "reservas"("barberia_id", "inicio");

-- CreateIndex
CREATE INDEX "reservas_cliente_id_idx" ON "reservas"("cliente_id");

-- CreateIndex
CREATE UNIQUE INDEX "mensajes_whatsapp_wa_message_id_key" ON "mensajes_whatsapp"("wa_message_id");

-- CreateIndex
CREATE INDEX "mensajes_whatsapp_barberia_id_telefono_creado_en_idx" ON "mensajes_whatsapp"("barberia_id", "telefono", "creado_en");

-- AddForeignKey
ALTER TABLE "barberos" ADD CONSTRAINT "barberos_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "servicios" ADD CONSTRAINT "servicios_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "barberos_servicios" ADD CONSTRAINT "barberos_servicios_barbero_id_fkey" FOREIGN KEY ("barbero_id") REFERENCES "barberos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "barberos_servicios" ADD CONSTRAINT "barberos_servicios_servicio_id_fkey" FOREIGN KEY ("servicio_id") REFERENCES "servicios"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "horarios_laborales" ADD CONSTRAINT "horarios_laborales_barbero_id_fkey" FOREIGN KEY ("barbero_id") REFERENCES "barberos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bloqueos" ADD CONSTRAINT "bloqueos_barbero_id_fkey" FOREIGN KEY ("barbero_id") REFERENCES "barberos"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "clientes" ADD CONSTRAINT "clientes_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_barbero_id_fkey" FOREIGN KEY ("barbero_id") REFERENCES "barberos"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_cliente_id_fkey" FOREIGN KEY ("cliente_id") REFERENCES "clientes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_servicio_id_fkey" FOREIGN KEY ("servicio_id") REFERENCES "servicios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mensajes_whatsapp" ADD CONSTRAINT "mensajes_whatsapp_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;
