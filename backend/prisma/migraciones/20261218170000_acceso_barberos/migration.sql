ALTER TYPE "rol_administrador" ADD VALUE 'BARBERO';

ALTER TABLE "administradores"
    ADD COLUMN "barbero_id" UUID,
    ADD COLUMN "version_acceso" INTEGER NOT NULL DEFAULT 0,
    ADD CONSTRAINT "administradores_barbero_id_fkey"
        FOREIGN KEY ("barbero_id") REFERENCES "barberos"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "administradores_acceso_barbero_check"
        CHECK (
            ("rol"::text = 'BARBERO' AND "barbero_id" IS NOT NULL AND "barberia_id" IS NULL)
            OR ("rol"::text <> 'BARBERO' AND "barbero_id" IS NULL)
        );

CREATE UNIQUE INDEX "administradores_barbero_id_key" ON "administradores"("barbero_id");

ALTER TABLE "sesiones_administrador"
    ADD COLUMN "version_acceso" INTEGER NOT NULL DEFAULT 0;
