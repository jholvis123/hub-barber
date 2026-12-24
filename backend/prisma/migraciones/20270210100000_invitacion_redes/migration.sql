-- Tras confirmar una cita, el bot invita al cliente a seguir las redes de la barbería como mucho una vez cada 30 días.
ALTER TABLE "clientes" ADD COLUMN "redes_invitado_en" TIMESTAMP(3);
