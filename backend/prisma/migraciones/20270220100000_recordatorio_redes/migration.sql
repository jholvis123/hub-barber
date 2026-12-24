-- «No recibir más» en el recordatorio mensual de redes: no se vuelve a escribir al cliente sobre las redes.
ALTER TABLE "clientes" ADD COLUMN "redes_baja_en" TIMESTAMP(3);
