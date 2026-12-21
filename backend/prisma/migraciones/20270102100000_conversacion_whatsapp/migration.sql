ALTER TABLE barberias ADD COLUMN revision_catalogo bigint NOT NULL DEFAULT 0;

CREATE FUNCTION revisar_catalogo_whatsapp() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  anterior uuid;
  siguiente uuid;
BEGIN
  IF TG_TABLE_NAME = 'barberos_servicios' THEN
    IF TG_OP <> 'INSERT' THEN SELECT barberia_id INTO anterior FROM barberos WHERE id = OLD.barbero_id; END IF;
    IF TG_OP <> 'DELETE' THEN SELECT barberia_id INTO siguiente FROM barberos WHERE id = NEW.barbero_id; END IF;
  ELSE
    IF TG_OP <> 'INSERT' THEN anterior := OLD.barberia_id; END IF;
    IF TG_OP <> 'DELETE' THEN siguiente := NEW.barberia_id; END IF;
  END IF;
  UPDATE barberias SET revision_catalogo = revision_catalogo + 1 WHERE id IN (anterior, siguiente);
  RETURN NULL;
END;
$$;

CREATE TRIGGER revisar_catalogo_barberos AFTER INSERT OR UPDATE OR DELETE ON barberos
FOR EACH ROW EXECUTE FUNCTION revisar_catalogo_whatsapp();
CREATE TRIGGER revisar_catalogo_servicios AFTER INSERT OR UPDATE OR DELETE ON servicios
FOR EACH ROW EXECUTE FUNCTION revisar_catalogo_whatsapp();
CREATE TRIGGER revisar_catalogo_asignaciones AFTER INSERT OR UPDATE OR DELETE ON barberos_servicios
FOR EACH ROW EXECUTE FUNCTION revisar_catalogo_whatsapp();

CREATE FUNCTION revisar_ficha_whatsapp() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.revision_catalogo := OLD.revision_catalogo + 1;
  RETURN NEW;
END;
$$;
CREATE TRIGGER revisar_catalogo_ficha BEFORE UPDATE OF slug, activa, nombre, direccion, zona_horaria, moneda ON barberias
FOR EACH ROW EXECUTE FUNCTION revisar_ficha_whatsapp();

CREATE TABLE latencia_chat_whatsapp (
  barberia_id uuid NOT NULL REFERENCES barberias(id) ON DELETE CASCADE,
  dia date NOT NULL,
  etapa text NOT NULL,
  rango integer NOT NULL,
  total integer NOT NULL,
  suma_ms bigint NOT NULL,
  PRIMARY KEY (barberia_id, dia, etapa, rango)
);
