-- Impide en la base de datos que un barbero tenga dos reservas activas que se crucen.
-- Es la última línea de defensa: aunque dos pedidos lleguen a la vez, PostgreSQL rechaza el segundo.
-- Rango [inicio, fin): una reserva que termina a las 10:00 no choca con otra que empieza a las 10:00.

CREATE EXTENSION IF NOT EXISTS btree_gist;

ALTER TABLE "reservas"
  ADD CONSTRAINT "reservas_sin_solape"
  EXCLUDE USING gist (
    "barbero_id" WITH =,
    tsrange("inicio", "fin", '[)') WITH &&
  )
  WHERE ("estado" IN ('PENDIENTE', 'CONFIRMADA'));
