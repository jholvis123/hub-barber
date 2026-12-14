-- Las fotos viven en el almacén de archivos; la tabla guarda solo su clave.
ALTER TABLE "barberos" RENAME COLUMN "foto_url" TO "foto_retrato";
ALTER TABLE "barberos" ADD COLUMN "foto_cuerpo" TEXT;
