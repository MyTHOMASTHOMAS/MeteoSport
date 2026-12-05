-- ============================================================================
-- MeteoSport — Date et heure de la source des points d'eau (node-pg-migrate, ADR-002)
-- Source  : tdd/docs/mpd.sql v1.2 (05/12/2026)
--
-- Une source externe de points d'eau date sa mise à jour à l'heure près
-- (SPEC-REF-03 AC-4, REQ-104, CASE-METEO-25) : source_maj_le passe de DATE à
-- TIMESTAMPTZ. Un jour déjà importé devient minuit, heure de La Réunion.
-- ============================================================================

-- Up Migration

ALTER TABLE point_eau
  ALTER COLUMN source_maj_le TYPE TIMESTAMPTZ
  USING (source_maj_le::timestamp AT TIME ZONE 'Indian/Reunion');

-- Down Migration

ALTER TABLE point_eau
  ALTER COLUMN source_maj_le TYPE DATE
  USING ((source_maj_le AT TIME ZONE 'Indian/Reunion')::date);
