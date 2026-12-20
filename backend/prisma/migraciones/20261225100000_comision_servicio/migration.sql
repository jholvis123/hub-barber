-- % de comisión del barbero en cada servicio (los barberos "por servicio" lo usan si no tienen una excepción).

-- AlterTable
ALTER TABLE "servicios" ADD COLUMN "comision_porcentaje" INTEGER;

ALTER TABLE "servicios" ADD CONSTRAINT "servicios_comision_porcentaje_check" CHECK ("comision_porcentaje" IS NULL OR "comision_porcentaje" BETWEEN 0 AND 100);
