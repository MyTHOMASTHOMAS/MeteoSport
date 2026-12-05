-- ============================================================================
-- MeteoSport — Pannes de source en cours (node-pg-migrate, ADR-002)
-- Source  : tdd/docs/mpd.sql v1.2 (05/12/2026)
--
-- Une source qui échoue pour un élément (zone, spot, sentier) est en panne
-- pour cet élément jusqu'au premier essai réussi (P-18). Un refus de quota
-- met en panne tous les éléments des sources qui partagent ce quota, même
-- ceux qui n'ont pas été essayés (P-19). La consultation le signale, sans
-- retirer une donnée encore à jour (P-1). Table technique, hors MCD, comme
-- compteur_appels.
-- ============================================================================

-- Up Migration

CREATE TABLE panne_source (
  source       VARCHAR(50)  NOT NULL REFERENCES source (code_source),
  type_donnee  VARCHAR(20)  NOT NULL,
  secteur_id   VARCHAR(50)  NOT NULL,
  depuis       TIMESTAMPTZ  NOT NULL,
  PRIMARY KEY (source, secteur_id),
  CONSTRAINT panne_source_type_ck CHECK (
    type_donnee IN ('previsions', 'marines', 'vigilances', 'etat_sentiers', 'points_eau')
  )
);
CREATE INDEX panne_source_secteur_idx ON panne_source (type_donnee, secteur_id);
COMMENT ON TABLE panne_source IS 'Panne en cours par source et par élément (P-18, P-19). Hors MCD.';

-- Down Migration

DROP TABLE panne_source;
