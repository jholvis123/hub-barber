ALTER TABLE "configuraciones_ia_whatsapp"
  ADD COLUMN "modelo_voz" TEXT NOT NULL DEFAULT 'whisper-large-v3-turbo',
  ADD COLUMN "audios_dia" INTEGER NOT NULL DEFAULT 30,
  ADD COLUMN "audios_mes" INTEGER NOT NULL DEFAULT 300;

ALTER TABLE "credenciales_ia_whatsapp"
  ADD COLUMN "voz_autorizada" BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE "consumo_ia_whatsapp"
  ADD COLUMN "segundos_audio" INTEGER NOT NULL DEFAULT 0,
  DROP CONSTRAINT "consumo_ia_whatsapp_origen_check",
  ADD CONSTRAINT "consumo_ia_whatsapp_origen_check"
    CHECK ("origen" IN ('whatsapp', 'verificacion', 'simulacion', 'historico', 'voz'));
