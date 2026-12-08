-- ============================================================================
-- MeteoSport — Distinction panne vs plafond atteint dans panne_source (P-16, P-18)
-- Source  : SPEC-METEO-01 / CASE-METEO-46
-- ============================================================================

-- Up Migration

ALTER TABLE panne_source
  ADD COLUMN motif VARCHAR(20) NOT NULL DEFAULT 'panne',
  ADD CONSTRAINT panne_source_motif_ck CHECK (
    motif IN ('panne', 'plafond_atteint')
  );

-- Down Migration

ALTER TABLE panne_source
  DROP CONSTRAINT panne_source_motif_ck,
  DROP COLUMN motif;

