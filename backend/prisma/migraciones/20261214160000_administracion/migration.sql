-- CreateEnum
CREATE TYPE "rol_administrador" AS ENUM ('SUPERADMIN', 'DUENO');

-- CreateTable
CREATE TABLE "administradores" (
    "id" UUID NOT NULL,
    "correo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "hash_contrasena" TEXT NOT NULL,
    "rol" "rol_administrador" NOT NULL DEFAULT 'SUPERADMIN',
    "barberia_id" UUID,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "ultimo_ingreso_en" TIMESTAMP(3),
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "administradores_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sesiones_administrador" (
    "id" UUID NOT NULL,
    "administrador_id" UUID NOT NULL,
    "hash_token" TEXT NOT NULL,
    "expira_en" TIMESTAMP(3) NOT NULL,
    "caduca_en" TIMESTAMP(3) NOT NULL,
    "ultimo_uso_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip" TEXT,
    "agente" TEXT,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sesiones_administrador_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auditoria" (
    "id" UUID NOT NULL,
    "administrador_id" UUID,
    "accion" TEXT NOT NULL,
    "entidad" TEXT NOT NULL,
    "entidad_id" TEXT,
    "barberia_id" UUID,
    "detalles" JSONB NOT NULL DEFAULT '{}',
    "ip" TEXT,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auditoria_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "administradores_correo_key" ON "administradores"("correo");

-- CreateIndex
CREATE UNIQUE INDEX "sesiones_administrador_hash_token_key" ON "sesiones_administrador"("hash_token");

-- CreateIndex
CREATE INDEX "sesiones_administrador_administrador_id_idx" ON "sesiones_administrador"("administrador_id");

-- CreateIndex
CREATE INDEX "auditoria_barberia_id_creado_en_idx" ON "auditoria"("barberia_id", "creado_en");

-- CreateIndex
CREATE INDEX "auditoria_administrador_id_creado_en_idx" ON "auditoria"("administrador_id", "creado_en");

-- AddForeignKey
ALTER TABLE "administradores" ADD CONSTRAINT "administradores_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sesiones_administrador" ADD CONSTRAINT "sesiones_administrador_administrador_id_fkey" FOREIGN KEY ("administrador_id") REFERENCES "administradores"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auditoria" ADD CONSTRAINT "auditoria_administrador_id_fkey" FOREIGN KEY ("administrador_id") REFERENCES "administradores"("id") ON DELETE SET NULL ON UPDATE CASCADE;

