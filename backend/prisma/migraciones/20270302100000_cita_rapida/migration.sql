-- Cliente de paso de las citas rápidas (uno por barbería).
ALTER TABLE "clientes" ADD COLUMN "de_paso" BOOLEAN NOT NULL DEFAULT false;
