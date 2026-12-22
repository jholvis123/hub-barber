ALTER TABLE configuraciones_ia_whatsapp ADD COLUMN memoria_horas integer NOT NULL DEFAULT 24
  CHECK (memoria_horas BETWEEN 1 AND 72);

ALTER TABLE conversaciones_whatsapp
  ADD COLUMN turnos jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN expira_en timestamp(3);
UPDATE conversaciones_whatsapp SET expira_en = actualizado_en + interval '30 minutes';
CREATE INDEX conversaciones_whatsapp_expira_en_idx ON conversaciones_whatsapp(expira_en);

ALTER TABLE hilos_whatsapp ADD COLUMN ultimo_evento_bot_en timestamp(3);
