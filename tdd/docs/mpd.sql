-- ============================================================================
-- MeteoSport — Modèle physique de données (MPD)
-- SGBD    : PostgreSQL 17 + PostGIS 3.5 (image postgis/postgis:17-3.5-alpine)
-- Sources : tdd/docs/mcd.md, tdd/docs/dictionnaire-donnees.md, ADR-002,
--           ADR-003, ADR-004, ADR-005
-- Version : v1.2 (05/12/2026) — à relire par l'équipe
--           v1.1 : profil_forme.taille en NUMERIC(4,1), taille décimale
--           acceptée (SPEC-AUTH-06 cas limite 3) ; migration
--           1796342400000_taille-decimale.
--           v1.2 : nature_date dans chaque table de données datées, pour
--           relire une date de réception comme telle (SPEC-METEO-06 cas
--           limite 6, REQ-104) ; migration 1796428800000_nature-date-meteo.
--           Table technique panne_source : panne en cours par source et par
--           élément (P-18, P-19) ; migration 1796428800001_panne-source.
--
-- Ce script est la référence de la première migration `node-pg-migrate`
-- (ADR-002). Il est rejouable sur une base vide.
--
-- Conventions :
--   - aucun DEFAULT now() : les instants viennent de Horloge.maintenant()
--     (ADR-004, ADR-011) ;
--   - aucun DEFAULT gen_random_uuid() : les identifiants sont attribués par
--     l'application (dictionnaire § 1.1) ;
--   - les références aux zones météo ne sont PAS des clés étrangères
--     (RG-12, ADR-002) ;
--   - les listes de valeurs fermées sont des CHECK, sauf ROLE, SPORT et
--     SOURCE, qui sont des entités du MCD (tables de référence).
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS postgis;

-- ============================================================================
-- 1. Tables de référence
-- ============================================================================

CREATE TABLE role (
  code_role     VARCHAR(30)  PRIMARY KEY,
  libelle_role  VARCHAR(100) NOT NULL
);
COMMENT ON TABLE role IS 'Rôles d''un compte (MCD : ROLE).';

CREATE TABLE sport (
  code_sport     VARCHAR(30)  PRIMARY KEY,
  libelle_sport  VARCHAR(100) NOT NULL
);
COMMENT ON TABLE sport IS 'Sports classés par un compte (MCD : SPORT).';

CREATE TABLE source (
  code_source              VARCHAR(50)  PRIMARY KEY,
  producteur               VARCHAR(200) NOT NULL,
  donnees_fournies         TEXT         NOT NULL,
  frequence_maj            VARCHAR(100) NOT NULL,
  quotas                   TEXT,
  conditions_utilisation   TEXT         NOT NULL,
  justification_fiabilite  TEXT         NOT NULL
);
COMMENT ON TABLE source IS 'Catalogue des sources externes (MCD : SOURCE, REQ-113, ADR-005).';

INSERT INTO role (code_role, libelle_role) VALUES
  ('pratiquant',     'Pratiquant'),
  ('administrateur', 'Administrateur');

INSERT INTO sport (code_sport, libelle_sport) VALUES
  ('trail', 'Trail'),
  ('peche', 'Pêche');

-- ============================================================================
-- 2. Comptes et profil
-- ============================================================================

CREATE TABLE compte (
  id                      UUID         PRIMARY KEY,
  email                   VARCHAR(254) NOT NULL,
  mot_de_passe_empreinte  VARCHAR(255) NOT NULL,
  attestation_15_ans      BOOLEAN      NOT NULL,
  inscrit_le              TIMESTAMPTZ  NOT NULL,
  cgu_version             VARCHAR(20)  NOT NULL,
  cgu_acceptees_le        TIMESTAMPTZ  NOT NULL,
  echecs_connexion        INTEGER      NOT NULL DEFAULT 0,
  bloque_jusqu_a          TIMESTAMPTZ,
  CONSTRAINT compte_attestation_ck CHECK (attestation_15_ans),
  CONSTRAINT compte_echecs_ck      CHECK (echecs_connexion >= 0)
);
-- RG-04 : email unique, insensible à la casse.
CREATE UNIQUE INDEX compte_email_uq ON compte (lower(email));
COMMENT ON TABLE compte IS 'Compte utilisateur (MCD : COMPTE).';

-- AVOIR (1,n)-(0,n)
CREATE TABLE compte_role (
  compte_id  UUID        NOT NULL REFERENCES compte (id) ON DELETE CASCADE,
  code_role  VARCHAR(30) NOT NULL REFERENCES role (code_role),
  PRIMARY KEY (compte_id, code_role)
);
COMMENT ON TABLE compte_role IS 'Association AVOIR : rôles d''un compte.';

-- CLASSER (2,2)-(0,n), attribut porté : rang
CREATE TABLE classement_sport (
  compte_id   UUID        NOT NULL REFERENCES compte (id) ON DELETE CASCADE,
  code_sport  VARCHAR(30) NOT NULL REFERENCES sport (code_sport),
  rang        SMALLINT    NOT NULL,
  PRIMARY KEY (compte_id, code_sport),
  CONSTRAINT classement_sport_rang_uq UNIQUE (compte_id, rang),  -- RG-03
  CONSTRAINT classement_sport_rang_ck CHECK (rang IN (1, 2))
);
COMMENT ON TABLE classement_sport IS 'Association CLASSER : classement des deux sports d''un compte.';

-- CONSENTIR (0,n)-(1,1)
CREATE TABLE consentement (
  id            UUID        PRIMARY KEY,
  compte_id     UUID        NOT NULL REFERENCES compte (id) ON DELETE CASCADE,
  recueilli_le  TIMESTAMPTZ NOT NULL,
  retire_le     TIMESTAMPTZ,
  CONSTRAINT consentement_dates_ck CHECK (retire_le IS NULL OR retire_le >= recueilli_le)
);
CREATE INDEX consentement_compte_idx ON consentement (compte_id);
-- RG-02 : au plus un consentement en cours par compte.
CREATE UNIQUE INDEX consentement_en_cours_uq ON consentement (compte_id) WHERE retire_le IS NULL;
COMMENT ON TABLE consentement IS 'Consentement aux données de forme, avec historique (SPEC-AUTH-05 cas 7).';

-- RENSEIGNER (0,1)-(1,1) : la clé du compte devient la clé du profil.
CREATE TABLE profil_forme (
  compte_id   UUID         PRIMARY KEY REFERENCES compte (id) ON DELETE CASCADE,
  age         SMALLINT,
  poids       NUMERIC(4,1),
  taille      NUMERIC(4,1),
  vma         NUMERIC(3,1),
  modifie_le  TIMESTAMPTZ  NOT NULL,
  -- Les plages plausibles sont paramétrées (profil.plages_plausibles) :
  -- la base ne garde qu'un filet de positivité.
  CONSTRAINT profil_forme_positif_ck CHECK (
    (age IS NULL OR age > 0) AND (poids IS NULL OR poids > 0) AND
    (taille IS NULL OR taille > 0) AND (vma IS NULL OR vma > 0)
  )
);
COMMENT ON TABLE profil_forme IS 'Profil de forme ; n''existe qu''avec un consentement en cours (RG-01).';

-- DEMANDER (0,1)-(1,1) : un seul jeton par compte (SPEC-AUTH-03 AC-4, ADR-004)
CREATE TABLE jeton_reinitialisation (
  id          UUID        PRIMARY KEY,
  compte_id   UUID        NOT NULL REFERENCES compte (id) ON DELETE CASCADE,
  empreinte   CHAR(64)    NOT NULL,
  expire_le   TIMESTAMPTZ NOT NULL,
  CONSTRAINT jeton_compte_uq    UNIQUE (compte_id),
  CONSTRAINT jeton_empreinte_uq UNIQUE (empreinte),
  CONSTRAINT jeton_empreinte_ck CHECK (empreinte ~ '^[0-9a-f]{64}$')
);
COMMENT ON TABLE jeton_reinitialisation IS 'Jeton de réinitialisation : empreinte SHA-256 seulement (ADR-004).';

-- Table technique imposée par connect-pg-simple (ADR-004). Pas de clé
-- étrangère vers compte : les sessions d'un compte sont supprimées par requête.
CREATE TABLE session (
  sid     VARCHAR      NOT NULL COLLATE "default" PRIMARY KEY,
  sess    JSON         NOT NULL,
  expire  TIMESTAMP(6) NOT NULL
);
CREATE INDEX "IDX_session_expire" ON session (expire);
COMMENT ON TABLE session IS 'Sessions serveur (connect-pg-simple, ADR-004). Hors MCD.';

-- ============================================================================
-- 3. Référentiels internes
-- ============================================================================

-- Spécialisation ACTIVITE (XT) : une table par entité. Le couple
-- (id, type_activite) est repris par les sous-types : une activité ne peut
-- être qu'un sentier OU un spot (exclusion garantie par la base).
CREATE TABLE activite (
  id             UUID         PRIMARY KEY,
  type_activite  VARCHAR(20)  NOT NULL,
  nom            VARCHAR(200) NOT NULL,
  maj_le         TIMESTAMPTZ  NOT NULL,
  CONSTRAINT activite_type_ck CHECK (type_activite IN ('sentier', 'spot_peche')),
  CONSTRAINT activite_id_type_uq UNIQUE (id, type_activite)
);
COMMENT ON TABLE activite IS 'Sur-type ACTIVITE : sentier ou spot de pêche (R-11).';

CREATE TABLE sentier (
  id                UUID                          PRIMARY KEY,
  type_activite     VARCHAR(20)                   NOT NULL DEFAULT 'sentier',
  cotation          VARCHAR(50)                   NOT NULL,
  trace             geometry(LineStringZ, 4326)   NOT NULL,
  longueur          NUMERIC(9,1)                  NOT NULL,
  denivele_positif  NUMERIC(7,1)                  NOT NULL,
  denivele_negatif  NUMERIC(7,1)                  NOT NULL,
  CONSTRAINT sentier_type_ck CHECK (type_activite = 'sentier'),
  CONSTRAINT sentier_activite_fk FOREIGN KEY (id, type_activite)
    REFERENCES activite (id, type_activite),
  CONSTRAINT sentier_trace_ck CHECK (ST_NPoints(trace) >= 2 AND ST_IsValid(trace)),
  CONSTRAINT sentier_mesures_ck CHECK (
    longueur >= 0 AND denivele_positif >= 0 AND denivele_negatif >= 0
  )
);
CREATE INDEX sentier_trace_gix ON sentier USING GIST (trace);
COMMENT ON TABLE sentier IS 'Sous-type SENTIER ; longueur et dénivelés calculés à l''import en EPSG:2975.';

CREATE TABLE spot_peche (
  id                     UUID                    PRIMARY KEY,
  type_activite          VARCHAR(20)             NOT NULL DEFAULT 'spot_peche',
  position               geometry(PointZ, 4326)  NOT NULL,
  commune                VARCHAR(100),
  -- ARROSER (0,1) : référence de zone sans clé étrangère (RG-12).
  secteur_pluie_zone_id  VARCHAR(50),
  CONSTRAINT spot_peche_type_ck CHECK (type_activite = 'spot_peche'),
  CONSTRAINT spot_peche_activite_fk FOREIGN KEY (id, type_activite)
    REFERENCES activite (id, type_activite)
);
CREATE INDEX spot_peche_position_gix ON spot_peche USING GIST (position);
COMMENT ON TABLE spot_peche IS 'Sous-type SPOT_PECHE.';

CREATE TABLE point_jonction (
  id        UUID                    PRIMARY KEY,
  position  geometry(PointZ, 4326)  NOT NULL
);
CREATE INDEX point_jonction_position_gix ON point_jonction USING GIST (position);

-- RELIER (2,n)-(0,n)
CREATE TABLE jonction_sentier (
  jonction_id  UUID NOT NULL REFERENCES point_jonction (id) ON DELETE CASCADE,
  sentier_id   UUID NOT NULL REFERENCES sentier (id),
  PRIMARY KEY (jonction_id, sentier_id)
);
CREATE INDEX jonction_sentier_sentier_idx ON jonction_sentier (sentier_id);
COMMENT ON TABLE jonction_sentier IS 'Association RELIER ; au moins 2 sentiers par jonction (contrôle à l''import).';

CREATE TABLE point_eau (
  id             UUID                    PRIMARY KEY,
  position       geometry(PointZ, 4326)  NOT NULL,
  nom            VARCHAR(200),
  source_maj_le  TIMESTAMPTZ
);
CREATE INDEX point_eau_position_gix ON point_eau USING GIST (position);

-- JALONNER (1,n)-(0,n)
CREATE TABLE point_eau_sentier (
  point_eau_id  UUID NOT NULL REFERENCES point_eau (id) ON DELETE CASCADE,
  sentier_id    UUID NOT NULL REFERENCES sentier (id),
  PRIMARY KEY (point_eau_id, sentier_id)
);
CREATE INDEX point_eau_sentier_sentier_idx ON point_eau_sentier (sentier_id);
COMMENT ON TABLE point_eau_sentier IS 'Association JALONNER ; au moins 1 sentier par point d''eau (contrôle à l''import).';

CREATE TABLE parcours_pilote (
  id   UUID         PRIMARY KEY,
  nom  VARCHAR(200) NOT NULL,
  CONSTRAINT parcours_pilote_nom_uq UNIQUE (nom)
);

-- COMPOSER (1,n)-(0,n), attribut porté : ordre
CREATE TABLE parcours_sentier (
  parcours_id  UUID     NOT NULL REFERENCES parcours_pilote (id) ON DELETE CASCADE,
  ordre        SMALLINT NOT NULL,
  sentier_id   UUID     NOT NULL REFERENCES sentier (id),
  PRIMARY KEY (parcours_id, ordre),  -- RG-05
  CONSTRAINT parcours_sentier_ordre_ck CHECK (ordre >= 1)
);
CREATE INDEX parcours_sentier_sentier_idx ON parcours_sentier (sentier_id);
COMMENT ON TABLE parcours_sentier IS 'Association COMPOSER : suite ordonnée des sentiers d''un parcours pilote.';

-- PROTÉGER (1,1)-(0,n) ; SURVEILLER (0,1)-(0,n) sans clé étrangère (RG-12).
CREATE TABLE critere_securite (
  id              UUID         PRIMARY KEY,
  sentier_id      UUID         NOT NULL REFERENCES sentier (id),
  sensibilite     VARCHAR(100) NOT NULL,
  condition       JSONB        NOT NULL,
  zone_id         VARCHAR(50),
  valide_recette  BOOLEAN      NOT NULL DEFAULT FALSE
);
CREATE INDEX critere_securite_sentier_idx ON critere_securite (sentier_id);
COMMENT ON TABLE critere_securite IS 'Critère de sécurité d''un sentier pilote (R-06) ; inactif tant que non validé.';

-- Identification relative par ATTRIBUER : clé (source, alias).
-- DÉSIGNER (1,1)-(0,n) vers ACTIVITE.
CREATE TABLE alias_source (
  source       VARCHAR(50)  NOT NULL REFERENCES source (code_source),
  alias        VARCHAR(100) NOT NULL,
  activite_id  UUID         NOT NULL REFERENCES activite (id),
  PRIMARY KEY (source, alias)  -- RG-15
);
CREATE INDEX alias_source_activite_idx ON alias_source (activite_id);
COMMENT ON TABLE alias_source IS 'Identifiant donné par une source à un sentier ou un spot (SPEC-REF-04 AC-9).';

-- ============================================================================
-- 4. Administration
-- ============================================================================

-- FORCER (1,1)-(0,n) ; POSER (0,1)-(0,n)
CREATE TABLE forcage_etat (
  id          UUID         PRIMARY KEY,
  sentier_id  UUID         NOT NULL REFERENCES sentier (id),
  etat_force  VARCHAR(10)  NOT NULL,
  pose_le     TIMESTAMPTZ  NOT NULL,
  expire_le   TIMESTAMPTZ,
  retire_le   TIMESTAMPTZ,
  motif       VARCHAR(500) NOT NULL,
  auteur_id   UUID         REFERENCES compte (id) ON DELETE SET NULL,
  CONSTRAINT forcage_etat_valeur_ck CHECK (etat_force IN ('ouvert', 'ferme')),
  CONSTRAINT forcage_etat_expire_ck CHECK (expire_le IS NULL OR expire_le > pose_le),
  CONSTRAINT forcage_etat_retire_ck CHECK (retire_le IS NULL OR retire_le >= pose_le)
);
CREATE INDEX forcage_etat_sentier_idx ON forcage_etat (sentier_id) WHERE retire_le IS NULL;
CREATE INDEX forcage_etat_auteur_idx ON forcage_etat (auteur_id);
COMMENT ON TABLE forcage_etat IS 'Forçage d''état d''un sentier (R-08) ; en vigueur selon RG-10.';

CREATE TABLE alerte (
  id         UUID        PRIMARY KEY,
  debut      TIMESTAMPTZ NOT NULL,
  expire_le  TIMESTAMPTZ,
  retire_le  TIMESTAMPTZ,
  contenu    TEXT        NOT NULL,
  CONSTRAINT alerte_expire_ck CHECK (expire_le IS NULL OR expire_le > debut)
);
COMMENT ON TABLE alerte IS 'Alerte administrateur (R-11) ; en cours selon RG-10.';

-- RATTACHER (1,n)-(0,n)
CREATE TABLE alerte_activite (
  alerte_id    UUID NOT NULL REFERENCES alerte (id) ON DELETE CASCADE,
  activite_id  UUID NOT NULL REFERENCES activite (id),
  PRIMARY KEY (alerte_id, activite_id)
);
CREATE INDEX alerte_activite_activite_idx ON alerte_activite (activite_id);
COMMENT ON TABLE alerte_activite IS 'Association RATTACHER ; au moins une activité par alerte (contrôle applicatif).';

-- ============================================================================
-- 5. Météo et données externes
-- ============================================================================

-- Copie du paramétrage GeoJSON, rechargée au démarrage (ADR-002, ADR-003).
CREATE TABLE zone_meteo (
  zone_id       VARCHAR(50)                    PRIMARY KEY,
  nom           VARCHAR(200)                   NOT NULL,
  type_zone     VARCHAR(20)                    NOT NULL,
  emprise       geometry(MultiPolygon, 4326)   NOT NULL,
  altitude_min  INTEGER,
  altitude_max  INTEGER,
  CONSTRAINT zone_meteo_type_ck CHECK (type_zone IN ('commune', 'secteur_altitude', 'station')),
  CONSTRAINT zone_meteo_emprise_ck CHECK (ST_IsValid(emprise)),
  CONSTRAINT zone_meteo_altitude_ck CHECK (
    altitude_min IS NULL OR altitude_max IS NULL OR altitude_max > altitude_min
  )
);
CREATE INDEX zone_meteo_emprise_gix ON zone_meteo USING GIST (emprise);
COMMENT ON TABLE zone_meteo IS 'Zone météo ; aucune clé étrangère ne la vise (RG-12). Non-chevauchement vérifié dans domain/ (RG-07).';

-- Spécialisation DONNEE_DATEE (XT) : sur-type absorbé dans chaque sous-type.
-- Chaque table porte maj_le et source (association FOURNIR), et la nature
-- de maj_le : date du producteur ou, à défaut, date de réception (REQ-104).

-- PREVISION_HORAIRE + PRÉVOIR
CREATE TABLE serie_meteo (
  zone_id      VARCHAR(50)   NOT NULL,
  creneau      TIMESTAMPTZ   NOT NULL,
  type_donnee  VARCHAR(20)   NOT NULL,
  valeur       NUMERIC(7,2)  NOT NULL,
  source       VARCHAR(50)   NOT NULL REFERENCES source (code_source),
  maj_le       TIMESTAMPTZ   NOT NULL,
  nature_date  VARCHAR(10)   NOT NULL DEFAULT 'producteur',
  PRIMARY KEY (zone_id, creneau, type_donnee),  -- RG-08
  CONSTRAINT serie_meteo_type_ck CHECK (
    type_donnee IN ('pluie', 'vent', 'temperature', 'ensoleillement')
  ),
  CONSTRAINT serie_meteo_heure_pleine_ck CHECK (EXTRACT(EPOCH FROM creneau)::BIGINT % 3600 = 0),
  CONSTRAINT serie_meteo_nature_date_ck CHECK (nature_date IN ('producteur', 'reception'))
);
CREATE INDEX serie_meteo_creneau_idx ON serie_meteo (creneau);
COMMENT ON TABLE serie_meteo IS 'Prévision horaire (MCD : PREVISION_HORAIRE), fenêtre glissante de 3 jours.';

-- RELEVE_PLUIE + MESURER
CREATE TABLE historique_pluie (
  zone_id  VARCHAR(50)  NOT NULL,
  creneau  TIMESTAMPTZ  NOT NULL,
  hauteur  NUMERIC(6,2) NOT NULL,
  source   VARCHAR(50)  NOT NULL REFERENCES source (code_source),
  maj_le   TIMESTAMPTZ  NOT NULL,
  nature_date VARCHAR(10)  NOT NULL DEFAULT 'producteur',
  PRIMARY KEY (zone_id, creneau),  -- RG-08
  CONSTRAINT historique_pluie_hauteur_ck CHECK (hauteur >= 0),
  CONSTRAINT historique_pluie_heure_pleine_ck CHECK (EXTRACT(EPOCH FROM creneau)::BIGINT % 3600 = 0),
  CONSTRAINT historique_pluie_nature_date_ck CHECK (nature_date IN ('producteur', 'reception'))
);
-- Purge au-delà de pluies.duree_conservation (RG-13).
CREATE INDEX historique_pluie_creneau_idx ON historique_pluie (creneau);
COMMENT ON TABLE historique_pluie IS 'Relevé de pluie (MCD : RELEVE_PLUIE) ; jamais affiché, purgé (RG-13).';

-- VIGILANCE + EXPOSER
CREATE TABLE vigilance (
  id       UUID         PRIMARY KEY,
  zone_id  VARCHAR(50)  NOT NULL,
  niveau   VARCHAR(30)  NOT NULL,
  debut    TIMESTAMPTZ  NOT NULL,
  fin      TIMESTAMPTZ,
  source   VARCHAR(50)  NOT NULL REFERENCES source (code_source),
  maj_le   TIMESTAMPTZ  NOT NULL,
  nature_date VARCHAR(10)  NOT NULL DEFAULT 'producteur',
  CONSTRAINT vigilance_periode_ck CHECK (fin IS NULL OR fin > debut),
  CONSTRAINT vigilance_nature_date_ck CHECK (nature_date IN ('producteur', 'reception'))
);
CREATE INDEX vigilance_zone_debut_idx ON vigilance (zone_id, debut);
COMMENT ON TABLE vigilance IS 'Vigilance officielle ; niveaux non fermés tant que SPEC-METEO-06 est ouvert.';

-- DONNEE_MARINE + DÉCRIRE
CREATE TABLE donnees_marines (
  spot_id        UUID         NOT NULL REFERENCES spot_peche (id),
  creneau        TIMESTAMPTZ  NOT NULL,
  houle          NUMERIC(4,2),
  vent           NUMERIC(5,1),
  hauteur_maree  NUMERIC(4,2),
  source         VARCHAR(50)  NOT NULL REFERENCES source (code_source),
  maj_le         TIMESTAMPTZ  NOT NULL,
  nature_date    VARCHAR(10)  NOT NULL DEFAULT 'producteur',
  PRIMARY KEY (spot_id, creneau),  -- RG-08
  CONSTRAINT donnees_marines_positif_ck CHECK (
    (houle IS NULL OR houle >= 0) AND (vent IS NULL OR vent >= 0)
  ),
  CONSTRAINT donnees_marines_heure_pleine_ck CHECK (EXTRACT(EPOCH FROM creneau)::BIGINT % 3600 = 0),
  CONSTRAINT donnees_marines_nature_date_ck CHECK (nature_date IN ('producteur', 'reception'))
);
CREATE INDEX donnees_marines_creneau_idx ON donnees_marines (creneau);
COMMENT ON TABLE donnees_marines IS 'Série horaire marine par spot (MCD : DONNEE_MARINE).';

-- ETAT_SENTIER_RECU + SIGNALER
CREATE TABLE etat_sentier_recu (
  sentier_id  UUID         NOT NULL REFERENCES sentier (id),
  source      VARCHAR(50)  NOT NULL REFERENCES source (code_source),
  etat        VARCHAR(10)  NOT NULL,
  maj_le      TIMESTAMPTZ  NOT NULL,
  nature_date VARCHAR(10)  NOT NULL DEFAULT 'producteur',
  PRIMARY KEY (sentier_id, source),  -- RG-09 : le plus récent par sentier et par source
  CONSTRAINT etat_sentier_recu_etat_ck CHECK (etat IN ('ouvert', 'ferme')),
  CONSTRAINT etat_sentier_recu_nature_date_ck CHECK (nature_date IN ('producteur', 'reception'))
);
COMMENT ON TABLE etat_sentier_recu IS 'Dernier état reçu par sentier et par source, conservé même périmé.';

-- Tables techniques hors MCD (journal et exploitation).
CREATE TABLE info_sans_correspondance (
  id        UUID         PRIMARY KEY,
  source    VARCHAR(50)  NOT NULL REFERENCES source (code_source),
  alias     VARCHAR(100) NOT NULL,
  contenu   JSONB        NOT NULL,
  recue_le  TIMESTAMPTZ  NOT NULL
);
CREATE INDEX info_sans_correspondance_recue_idx ON info_sans_correspondance (recue_le);
COMMENT ON TABLE info_sans_correspondance IS 'Information reçue sans élément connu (SPEC-REF-06 AC-2). Hors MCD.';

CREATE TABLE compteur_appels (
  source  VARCHAR(50) NOT NULL REFERENCES source (code_source),
  jour    DATE        NOT NULL,
  nombre  INTEGER     NOT NULL DEFAULT 0,
  PRIMARY KEY (source, jour),
  CONSTRAINT compteur_appels_nombre_ck CHECK (nombre >= 0)
);
COMMENT ON TABLE compteur_appels IS 'Compteur quotidien d''appels par source (ADR-005). Hors MCD.';

CREATE TABLE panne_source (
  source       VARCHAR(50)  NOT NULL REFERENCES source (code_source),
  type_donnee  VARCHAR(20)  NOT NULL,
  secteur_id   VARCHAR(50)  NOT NULL,  -- zone, spot ou sentier (sans clé étrangère, RG-12)
  depuis       TIMESTAMPTZ  NOT NULL,
  PRIMARY KEY (source, secteur_id),
  CONSTRAINT panne_source_type_ck CHECK (
    type_donnee IN ('previsions', 'marines', 'vigilances', 'etat_sentiers', 'points_eau')
  )
);
CREATE INDEX panne_source_secteur_idx ON panne_source (type_donnee, secteur_id);
COMMENT ON TABLE panne_source IS 'Panne en cours par source et par élément (P-18, P-19). Hors MCD.';

-- ============================================================================
-- 6. Paramétrage (texte actuel d'ADR-003, option C)
-- ============================================================================

CREATE TABLE parametre (
  cle        VARCHAR(100) PRIMARY KEY,
  domaine    VARCHAR(10)  NOT NULL,
  valeur     JSONB        NOT NULL,
  unite      VARCHAR(20),
  borne_min  NUMERIC,
  borne_max  NUMERIC,
  libelle    VARCHAR(200) NOT NULL,
  CONSTRAINT parametre_domaine_ck CHECK (domaine IN ('CALC', 'GPX', 'METEO', 'TRAIL', 'AUTH')),
  CONSTRAINT parametre_bornes_ck CHECK (
    borne_min IS NULL OR borne_max IS NULL OR borne_max >= borne_min
  )
);
COMMENT ON TABLE parametre IS 'Paramètre métier scalaire, validé par Zod (ADR-003).';

-- HISTORISER (1,1)-(0,n) ; EFFECTUER (0,1)-(0,n)
CREATE TABLE historique_parametre (
  id               UUID         PRIMARY KEY,
  cle              VARCHAR(100) NOT NULL REFERENCES parametre (cle),
  ancienne_valeur  JSONB        NOT NULL,
  nouvelle_valeur  JSONB        NOT NULL,
  motif            VARCHAR(500) NOT NULL,
  modifie_le       TIMESTAMPTZ  NOT NULL,
  auteur_id        UUID         REFERENCES compte (id) ON DELETE SET NULL
);
CREATE INDEX historique_parametre_cle_idx ON historique_parametre (cle, modifie_le);
CREATE INDEX historique_parametre_auteur_idx ON historique_parametre (auteur_id);
COMMENT ON TABLE historique_parametre IS 'Historique des modifications d''un paramètre (MCD : MODIFICATION_PARAMETRE).';

COMMIT;
