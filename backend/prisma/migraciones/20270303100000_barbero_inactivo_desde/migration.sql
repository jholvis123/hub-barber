-- Desde cuándo un barbero está inactivo: la liquidación cuenta su sueldo hasta ese día.
ALTER TABLE "barberos" ADD COLUMN "inactivo_desde" TIMESTAMP(3);
-- Los que ya estaban inactivos: se toma su última modificación como aproximación.
UPDATE "barberos" SET "inactivo_desde" = COALESCE("eliminado_en", "actualizado_en") WHERE "activo" = false;
