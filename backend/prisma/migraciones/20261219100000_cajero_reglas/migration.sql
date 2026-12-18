ALTER TYPE "rol_administrador" ADD VALUE 'CAJERO';

ALTER TABLE "barberias"
    ADD COLUMN "reglas" JSONB NOT NULL DEFAULT '{}';
