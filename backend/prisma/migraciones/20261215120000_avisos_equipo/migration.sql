-- WhatsApp del dueño y de cada barbero, para avisarles de las citas.
ALTER TABLE "barberias" ADD COLUMN "whatsapp_dueno" TEXT;
ALTER TABLE "barberos" ADD COLUMN "whatsapp" TEXT;
