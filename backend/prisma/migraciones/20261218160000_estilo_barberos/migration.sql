-- Fondo de "Elige tu barbero" que elige el superadmin.
ALTER TABLE "barberias" ADD COLUMN "estilo_barberos" TEXT NOT NULL DEFAULT 'clasico';
