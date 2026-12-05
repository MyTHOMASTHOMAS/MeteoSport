-- ============================================================================
-- MeteoSport — Nature de la date des données externes (node-pg-migrate, ADR-002)
-- Source  : tdd/docs/mpd.sql v1.2 (05/12/2026)
--
-- Quand la source ne fournit pas de date de mise à jour, la date de réception
-- est reprise comme date de la donnée et présentée comme une date de réception
-- (SPEC-METEO-06 cas limite 6, REQ-104). Cette nature est enregistrée avec
-- maj_le, pour être relue après un redémarrage (CASE-METEO-44).
-- ============================================================================

-- Up Migration

ALTER TABLE serie_meteo
  ADD COLUMN nature_date VARCHAR(10) NOT NULL DEFAULT 'producteur',
  ADD CONSTRAINT serie_meteo_nature_date_ck
    CHECK (nature_date IN ('producteur', 'reception'));

ALTER TABLE historique_pluie
  ADD COLUMN nature_date VARCHAR(10) NOT NULL DEFAULT 'producteur',
  ADD CONSTRAINT historique_pluie_nature_date_ck
    CHECK (nature_date IN ('producteur', 'reception'));

ALTER TABLE vigilance
  ADD COLUMN nature_date VARCHAR(10) NOT NULL DEFAULT 'producteur',
  ADD CONSTRAINT vigilance_nature_date_ck
    CHECK (nature_date IN ('producteur', 'reception'));

ALTER TABLE donnees_marines
  ADD COLUMN nature_date VARCHAR(10) NOT NULL DEFAULT 'producteur',
  ADD CONSTRAINT donnees_marines_nature_date_ck
    CHECK (nature_date IN ('producteur', 'reception'));

ALTER TABLE etat_sentier_recu
  ADD COLUMN nature_date VARCHAR(10) NOT NULL DEFAULT 'producteur',
  ADD CONSTRAINT etat_sentier_recu_nature_date_ck
    CHECK (nature_date IN ('producteur', 'reception'));

-- Down Migration

ALTER TABLE etat_sentier_recu DROP COLUMN nature_date;
ALTER TABLE donnees_marines DROP COLUMN nature_date;
ALTER TABLE vigilance DROP COLUMN nature_date;
ALTER TABLE historique_pluie DROP COLUMN nature_date;
ALTER TABLE serie_meteo DROP COLUMN nature_date;
