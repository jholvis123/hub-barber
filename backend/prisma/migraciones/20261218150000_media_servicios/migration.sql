-- Foto o video de cada servicio y cómo se muestra en la web.
ALTER TABLE "servicios" ADD COLUMN "media_tipo" TEXT;
ALTER TABLE "servicios" ADD COLUMN "media_clave" TEXT;
ALTER TABLE "servicios" ADD COLUMN "media_portada" TEXT;
ALTER TABLE "barberias" ADD COLUMN "estilo_servicios" TEXT NOT NULL DEFAULT 'desplegable';
