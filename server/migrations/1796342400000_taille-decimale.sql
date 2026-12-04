-- ============================================================================
-- MeteoSport — Taille du profil en décimal (node-pg-migrate, ADR-002)
-- Source  : tdd/docs/mpd.sql v1.1 (04/12/2026)
--
-- La saisie accepte une taille décimale (SPEC-AUTH-06, cas limite 3 :
-- « acceptée pour le poids, la taille et la VMA »), comme le poids :
-- SMALLINT refusait 178,4 cm à l'enregistrement.
-- ============================================================================

-- Up Migration

ALTER TABLE profil_forme
  ALTER COLUMN taille TYPE NUMERIC(4,1);

-- Down Migration

ALTER TABLE profil_forme
  ALTER COLUMN taille TYPE SMALLINT USING round(taille)::smallint;
