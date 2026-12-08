-- ============================================================================
-- MeteoSport — Ajout du type 'rafales' dans serie_meteo (node-pg-migrate)
-- Source  : SPEC-METEO-06 / CASE-METEO-32 (rafales de vent horaires)
-- ============================================================================

-- Up Migration

ALTER TABLE serie_meteo
  DROP CONSTRAINT serie_meteo_type_ck,
  ADD CONSTRAINT serie_meteo_type_ck CHECK (
    type_donnee IN ('pluie', 'vent', 'temperature', 'ensoleillement', 'rafales')
  );

-- Down Migration

DELETE FROM serie_meteo WHERE type_donnee = 'rafales';

ALTER TABLE serie_meteo
  DROP CONSTRAINT serie_meteo_type_ck,
  ADD CONSTRAINT serie_meteo_type_ck CHECK (
    type_donnee IN ('pluie', 'vent', 'temperature', 'ensoleillement')
  );

