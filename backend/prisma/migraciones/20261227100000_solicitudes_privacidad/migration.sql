CREATE TYPE "TipoSolicitudPrivacidad" AS ENUM ('acceso', 'correccion', 'eliminacion');
CREATE TYPE "EstadoSolicitudPrivacidad" AS ENUM ('pendiente', 'en_revision', 'verificada', 'resuelta', 'rechazada');
CREATE TYPE "MetodoSolicitudPrivacidad" AS ENUM ('canal_preexistente', 'presencial');
CREATE TYPE "AutorMensajePrivacidad" AS ENUM ('solicitante', 'equipo', 'interno');

CREATE TABLE "solicitudes_privacidad" (
    "id" UUID NOT NULL PRIMARY KEY,
    "codigo_hash" TEXT NOT NULL,
    "barberia_id" UUID,
    "barberia_nombre" TEXT,
    "tipo" "TipoSolicitudPrivacidad" NOT NULL,
    "estado" "EstadoSolicitudPrivacidad" NOT NULL DEFAULT 'pendiente',
    "contacto" TEXT NOT NULL,
    "descripcion" TEXT NOT NULL,
    "metodo" "MetodoSolicitudPrivacidad",
    "nota" TEXT,
    "revision" JSONB,
    "version" INTEGER NOT NULL DEFAULT 0,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "solicitudes_privacidad_barberia_id_fkey" FOREIGN KEY ("barberia_id") REFERENCES "barberias"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "solicitudes_privacidad_codigo_hash_key" ON "solicitudes_privacidad"("codigo_hash");
CREATE INDEX "solicitudes_privacidad_creado_en_id_idx" ON "solicitudes_privacidad"("creado_en", "id");
CREATE INDEX "solicitudes_privacidad_barberia_id_idx" ON "solicitudes_privacidad"("barberia_id");

CREATE TABLE "mensajes_privacidad" (
    "id" UUID NOT NULL PRIMARY KEY,
    "solicitud_id" UUID NOT NULL,
    "autor" "AutorMensajePrivacidad" NOT NULL,
    "texto" TEXT NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "mensajes_privacidad_solicitud_id_fkey" FOREIGN KEY ("solicitud_id") REFERENCES "solicitudes_privacidad"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "mensajes_privacidad_solicitud_id_creado_en_idx" ON "mensajes_privacidad"("solicitud_id", "creado_en");

CREATE TABLE "limites_privacidad" (
    "clave" TEXT NOT NULL PRIMARY KEY,
    "ventana" TIMESTAMP(3) NOT NULL,
    "cantidad" INTEGER NOT NULL
);
CREATE INDEX "limites_privacidad_ventana_idx" ON "limites_privacidad"("ventana");
