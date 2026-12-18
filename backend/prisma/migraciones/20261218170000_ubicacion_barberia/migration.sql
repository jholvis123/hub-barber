-- AlterTable
ALTER TABLE "barberias" ADD COLUMN     "latitud" DOUBLE PRECISION,
ADD COLUMN     "longitud" DOUBLE PRECISION,
ADD COLUMN     "foto_entrada" TEXT;

-- AlterTable
ALTER TABLE "reservas" ADD COLUMN     "llegada" TEXT,
ADD COLUMN     "llegada_en" TIMESTAMP(3);
