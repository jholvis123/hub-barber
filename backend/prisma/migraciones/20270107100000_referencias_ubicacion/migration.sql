BEGIN;

-- Las referencias para llegar pasan de la ficha del bot a los datos de ubicación de la barbería.
ALTER TABLE "barberias" ADD COLUMN "referencias" TEXT;
UPDATE "barberias"
  SET "referencias" = NULLIF(BTRIM("ficha_bot"->>'referencias'), ''),
      "ficha_bot" = "ficha_bot" - 'referencias'
  WHERE "ficha_bot" ? 'referencias';

COMMIT;
