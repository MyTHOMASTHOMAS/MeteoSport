-- ============================================================================
-- MeteoSport — Conservation des pluies en heures (node-pg-migrate, ADR-003)
-- Source  : server/data/parametres-initiaux.json (05/12/2026)
--
-- La durée de conservation de l'historique des pluies se règle à l'heure près,
-- comme les périodes de cumul qu'elle doit couvrir (SPEC-METEO-05 AC-6,
-- CASE-METEO-24). Le paramètre en jours est remplacé par un paramètre en
-- heures ; la valeur et l'historique sont convertis.
-- ============================================================================

-- Up Migration

INSERT INTO parametre (cle, domaine, valeur, unite, borne_min, borne_max, libelle)
SELECT 'METEO.duree_conservation_pluies_h', domaine,
       to_jsonb((valeur #>> '{}')::numeric * 24), 'h', 1, 8760,
       'Durée de conservation de l''historique interne des pluies'
FROM parametre
WHERE cle = 'METEO.duree_conservation_pluies_j'
ON CONFLICT (cle) DO NOTHING;

UPDATE historique_parametre
SET cle = 'METEO.duree_conservation_pluies_h',
    ancienne_valeur = to_jsonb((ancienne_valeur #>> '{}')::numeric * 24),
    nouvelle_valeur = to_jsonb((nouvelle_valeur #>> '{}')::numeric * 24)
WHERE cle = 'METEO.duree_conservation_pluies_j'
  AND EXISTS (SELECT 1 FROM parametre WHERE cle = 'METEO.duree_conservation_pluies_h');

DELETE FROM parametre WHERE cle = 'METEO.duree_conservation_pluies_j';

-- Down Migration

INSERT INTO parametre (cle, domaine, valeur, unite, borne_min, borne_max, libelle)
SELECT 'METEO.duree_conservation_pluies_j', domaine,
       to_jsonb(GREATEST(1, CEIL((valeur #>> '{}')::numeric / 24))), 'jours', 1, 365,
       'Durée de conservation de l''historique interne des pluies'
FROM parametre
WHERE cle = 'METEO.duree_conservation_pluies_h'
ON CONFLICT (cle) DO NOTHING;

UPDATE historique_parametre
SET cle = 'METEO.duree_conservation_pluies_j',
    ancienne_valeur = to_jsonb(GREATEST(1, CEIL((ancienne_valeur #>> '{}')::numeric / 24))),
    nouvelle_valeur = to_jsonb(GREATEST(1, CEIL((nouvelle_valeur #>> '{}')::numeric / 24)))
WHERE cle = 'METEO.duree_conservation_pluies_h'
  AND EXISTS (SELECT 1 FROM parametre WHERE cle = 'METEO.duree_conservation_pluies_j');

DELETE FROM parametre WHERE cle = 'METEO.duree_conservation_pluies_h';
