# Modèle physique de données (MPD) — MeteoSport

**Version :** v1 (02/12/2026)
**Statut :** proposé, à relire par l'équipe
**SGBD :** PostgreSQL 17 + PostGIS 3.5 (image `postgis/postgis:17-3.5-alpine`,
`docker-compose.yml`)
**Script :** [`mpd.sql`](mpd.sql) — référence de la première migration
`node-pg-migrate` (`ADR-002`)
**Diagramme :** [`mpd.puml`](mpd.puml) → [`mpd.svg`](mpd.svg)
**Sources :** [`mcd.md`](mcd.md), [`dictionnaire-donnees.md`](dictionnaire-donnees.md),
`ADR-002`, `ADR-003`, `ADR-004`, `ADR-005`.

> Le MPD traduit le MCD en tables PostgreSQL : clés primaires et étrangères,
> types, contraintes `CHECK`, index. Il ajoute les tables techniques que le MCD
> laisse de côté (sessions, journal, compteur d'appels). Le script `mpd.sql`
> fait foi ; ce document explique les choix.

![MPD](mpd.svg)

---

## 1. Conventions physiques

| Sujet | Règle | Source |
|---|---|---|
| Noms | `snake_case`, au singulier, codes du dictionnaire | `dictionnaire-donnees.md` § 1 |
| Identifiants | `UUID`, **sans** `DEFAULT` : attribués par l'application | dictionnaire § 1.1 |
| Instants | `TIMESTAMPTZ`, **sans** `DEFAULT now()` : l'instant vient de `Horloge.maintenant()` | `ADR-004`, `ADR-011` |
| Listes fermées | `VARCHAR` + `CHECK (… IN …)` ; pas de type `ENUM` PostgreSQL, plus pénible à faire évoluer par migration | dictionnaire § 1.1 |
| Listes ouvertes | `VARCHAR` sans `CHECK` : `cotation` (référentiel importé), `vigilance.niveau` (`SPEC-METEO-06` ouvert) | dictionnaire § 5 |
| Géométries | `geometry(…Z, 4326)` pour les tracés et les points, `geometry(MultiPolygon, 4326)` pour les emprises ; index `GIST` sur chaque colonne géométrique | `ADR-002` |
| Valeurs structurées | `JSONB` (`condition`, `valeur` des paramètres, `contenu` reçu) | dictionnaire § 1.1 |
| Index | un index sur chaque clé étrangère qui ne commence pas une clé primaire, et sur les colonnes des purges (`creneau`) | — |

---

## 2. Passage du MCD au MPD

### 2.1 Entités

Chaque entité devient une table ; son identifiant devient la clé primaire.

| Entité MCD | Table | Clé primaire |
|---|---|---|
| COMPTE | `compte` | `id` |
| ROLE | `role` | `code_role` |
| SPORT | `sport` | `code_sport` |
| CONSENTEMENT | `consentement` | `id` |
| PROFIL_FORME | `profil_forme` | `compte_id` *(voir 2.2)* |
| JETON_REINITIALISATION | `jeton_reinitialisation` | `id` |
| ACTIVITE / SENTIER / SPOT_PECHE | `activite`, `sentier`, `spot_peche` | `id` *(voir 2.3)* |
| POINT_JONCTION | `point_jonction` | `id` |
| POINT_EAU | `point_eau` | `id` |
| PARCOURS_PILOTE | `parcours_pilote` | `id` |
| CRITERE_SECURITE | `critere_securite` | `id` |
| ALIAS_SOURCE | `alias_source` | `(source, alias)` — identification relative |
| FORCAGE_ETAT | `forcage_etat` | `id` |
| ALERTE | `alerte` | `id` |
| SOURCE | `source` | `code_source` |
| ZONE_METEO | `zone_meteo` | `zone_id` |
| PREVISION_HORAIRE | `serie_meteo` | `(zone_id, creneau, type_donnee)` *(voir 2.3)* |
| RELEVE_PLUIE | `historique_pluie` | `(zone_id, creneau)` |
| VIGILANCE | `vigilance` | `id` |
| DONNEE_MARINE | `donnees_marines` | `(spot_id, creneau)` |
| ETAT_SENTIER_RECU | `etat_sentier_recu` | `(sentier_id, source)` |
| PARAMETRE | `parametre` | `cle` |
| MODIFICATION_PARAMETRE | `historique_parametre` | `id` |

### 2.2 Associations

| Association | Cardinalités | Traduction |
|---|---|---|
| AVOIR | 1,n – 0,n | Table `compte_role` |
| CLASSER | 2,2 – 0,n | Table `classement_sport`, avec l'attribut `rang` |
| COMPOSER | 1,n – 0,n | Table `parcours_sentier`, clé `(parcours_id, ordre)` |
| RELIER | 2,n – 0,n | Table `jonction_sentier` |
| JALONNER | 1,n – 0,n | Table `point_eau_sentier` |
| RATTACHER | 1,n – 0,n | Table `alerte_activite` |
| RENSEIGNER | 0,1 – 1,1 | `profil_forme.compte_id` est à la fois clé primaire et clé étrangère : l'unicité du profil par compte est garantie par la base |
| CONSENTIR, DEMANDER | 0,n – 1,1 | Clé étrangère `compte_id NOT NULL` |
| PROTÉGER, FORCER, SIGNALER, DÉCRIRE | x,n – 1,1 | Clé étrangère `NOT NULL` vers `sentier` ou `spot_peche` |
| HISTORISER | 0,n – 1,1 | Clé étrangère `cle NOT NULL` vers `parametre` |
| DÉSIGNER | 0,n – 1,1 | Clé étrangère `activite_id NOT NULL` vers `activite` |
| ATTRIBUER | 0,n – (1,1) | `source` fait partie de la clé primaire d'`alias_source` |
| FOURNIR | 0,n – 1,1 | Colonne `source NOT NULL` → `source`, dans chaque table issue de DONNEE_DATEE |
| POSER, EFFECTUER | 0,n – 0,1 | `auteur_id` facultatif, `ON DELETE SET NULL` |
| ARROSER, SURVEILLER | 0,n – 0,1 | `secteur_pluie_zone_id` / `zone_id` facultatifs, **sans** clé étrangère (RG-12) |
| PRÉVOIR, MESURER, EXPOSER | 0,n – 1,1 | `zone_id NOT NULL`, **sans** clé étrangère (RG-12) |

### 2.3 Spécialisations

**ACTIVITE (XT) → une table par entité.** `activite` garde `nom` et
`maj_le` ; `sentier` et `spot_peche` reprennent la même clé `id`. Ce choix
donne de vraies clés étrangères à `alerte_activite` et `alias_source`, qui
visent indifféremment un sentier ou un spot.

- **Exclusion garantie par la base** : `activite` porte `type_activite` et une
  contrainte `UNIQUE (id, type_activite)`. Chaque sous-type référence ce couple,
  avec une colonne `type_activite` figée par `CHECK`. Un même `id` ne peut donc
  pas être à la fois sentier et spot.
- **Totalité contrôlée par l'import** : une ligne `activite` sans sous-type
  n'est pas interdite par la base. L'import crée les deux lignes dans la même
  transaction.

**DONNEE_DATEE (XT) → sur-type absorbé dans les sous-types.** Il n'y a pas de
table `donnee_datee` : chaque sous-type porte `maj_le` et `source`. Les
sous-types n'ont aucune association commune hormis FOURNIR, et leurs clés
naturelles (`zone, creneau, type`…) portent les règles d'écrasement RG-08 et
RG-09 : un identifiant artificiel commun les rendrait plus difficiles à
garantir. Seule `vigilance` garde un `id`, faute de clé naturelle connue
(`SPEC-METEO-06` ouvert).

---

## 3. Où chaque règle de gestion est garantie

| Règle | Garantie par la base | Reste à l'application |
|---|---|---|
| RG-01 profil ⇔ consentement en cours | — | Le service efface le profil au retrait du consentement, dans la même transaction |
| RG-02 un consentement en cours | Index unique partiel `consentement_en_cours_uq` (`WHERE retire_le IS NULL`) | — |
| RG-03 rang unique | `UNIQUE (compte_id, rang)` + `CHECK (rang IN (1, 2))` | Présence des **deux** sports (cardinalité 2,2) |
| RG-04 email unique | Index unique sur `lower(email)` | — |
| RG-05 ordre unique, 3 parcours | Clé `(parcours_id, ordre)` | Nombre de parcours (panel fermé, chargé à l'import) |
| RG-06 critères sur sentiers pilotes | — | Contrôle à l'import |
| RG-07 zones sans chevauchement | `CHECK (ST_IsValid(emprise))` seulement | Vérification dans `domain/` au démarrage (`ADR-002`) |
| RG-08 un exemplaire par créneau | Clés primaires de `serie_meteo`, `historique_pluie`, `donnees_marines` ; écrasement par `INSERT … ON CONFLICT DO UPDATE` | — |
| RG-09 dernier état par source | Clé `(sentier_id, source)` | Règle « fermé l'emporte » dans les moteurs (`ADR-008`) |
| RG-10 forçage / alerte en cours | `CHECK` sur l'ordre des dates | Calcul avec `Horloge.maintenant()` |
| RG-11 suppression d'un compte | `ON DELETE CASCADE` (rôles, classement, consentements, profil, jetons) ; `ON DELETE SET NULL` (forçages, historique des paramètres) | Suppression des sessions par requête, même transaction (`ADR-004`) |
| RG-12 zones retirées | Aucune clé étrangère vers `zone_meteo` | Contrôle et signalement au démarrage |
| RG-13 purge des pluies | Index sur `historique_pluie.creneau` | Tâche planifiée (`ADR-002`) |
| RG-14 auteur administrateur | — | Contrôle d'accès des routes d'administration |
| RG-15 alias unique par source | Clé `(source, alias)` | Détection des doublons avant écriture (`ADR-002`) |

Autres garanties ajoutées au niveau physique :

- `compte.attestation_15_ans` doit valoir `TRUE` (`REQ-015`) ;
- `jeton_reinitialisation.compte_id` : unique, un seul jeton par compte
  (`SPEC-AUTH-03` AC-4, `ADR-004`) : une nouvelle demande remplace l'ancien
  jeton dans la même transaction ;
- `jeton_reinitialisation.empreinte` : 64 caractères hexadécimaux, unique ;
  l'usage unique est assuré par la suppression du jeton dans la transaction
  qui change le mot de passe (`SPEC-AUTH-03`), d'où l'absence de date
  d'utilisation ;
- `sentier.trace` : `LineStringZ` d'au moins deux points, valide ; un tracé
  sans altitude est refusé par le type de colonne ;
- `serie_meteo`, `historique_pluie`, `donnees_marines` : `creneau` à l'heure
  pleine ;
- mesures (`longueur`, dénivelés, `hauteur`, `houle`, `vent`, `nombre`)
  positives ou nulles ;
- les **plages plausibles** du profil ne sont **pas** des `CHECK` : ce sont des
  paramètres (`profil.plages_plausibles`), la base ne garde que « > 0 ».

---

## 4. Tables techniques (hors MCD)

| Table | Rôle | Particularité | Source |
|---|---|---|---|
| `session` | Sessions serveur | Structure imposée par `connect-pg-simple` (`sid`, `sess`, `expire`) ; aucune clé étrangère vers `compte` | `ADR-004` |
| `info_sans_correspondance` | Journal des informations reçues pour un alias inconnu | Jamais affichée | `SPEC-REF-06` AC-2 |
| `compteur_appels` | Appels du jour par source | Clé `(source, jour)` ; incrément atomique | `ADR-005` |
| `panne_source` | Panne en cours par source et par élément | Créée au premier échec, supprimée au premier essai réussi | `P-18`, `P-19` |

Les grilles de règles restent hors base, versionnées dans le dépôt
(dictionnaire § 3.5).

---

## 5. Écarts avec le dictionnaire de données

Le MPD suit le MCD quand les deux documents divergent. Le dictionnaire complet
et le dictionnaire simplifié ont été alignés en v1.1 ; le tableau garde la trace
des changements.

| Dictionnaire v1 | MPD | Raison |
|---|---|---|
| `compte.roles` : liste de valeurs multiple | Table `compte_role` + table `role` | ROLE est une entité du MCD |
| `classement_sports.sport` | `classement_sport.code_sport` → `sport` | SPORT est une entité du MCD |
| Pas de table `activite` ; `type_element` / `type_activite` + `element_id` dans `alias_source` et `alerte_activite` | Table `activite` ; `activite_id` avec clé étrangère | Sur-type ACTIVITE du MCD ; intégrité garantie par la base |
| `sentier.nom`, `spot_peche.nom`, `maj_le` | Dans `activite` | Attributs du sur-type |
| `source` absent de `historique_pluie`, `vigilance`, `donnees_marines` | `source NOT NULL` dans toutes les tables de données datées | FOURNIR (1,1) dans le MCD |
| `source` en texte libre | Clé étrangère vers `source` | SOURCE est une entité du MCD |
| `parcours_sentier` sans clé précisée | Clé `(parcours_id, ordre)` | RG-05 ; un sentier peut figurer deux fois dans un parcours |

---

## 6. Points ouverts

| Point | Effet sur le MPD |
|---|---|
| `ZO-26` — conservation après suppression d'un compte | Une table de preuve anonymisée, sans clé étrangère, remplacerait la cascade sur `consentement` |
| `ADR-003` : option C dans le texte, option B choisie par l'équipe | `parametre` et `historique_parametre` suivent le texte ; avec l'option B, `historique_parametre` disparaît |
| Niveaux de vigilance et granularité (`SPEC-METEO-06`) | `niveau` sans `CHECK` ; une vigilance multi-zones demanderait une table `vigilance_zone` |
| Structure de `condition` (`critere_securite`) | `JSONB` libre, validé par `Zod` à l'import ; à figer après la recette |
| Plafond de 3 parcours pilotes, cardinalités 2,n / 1,n | Contrôlés par l'import, pas par la base |
| Codes et types | À confirmer par la première migration `node-pg-migrate` |

---

## 7. Vérification

Le script a été joué sur une base vide `postgis/postgis:17-3.5-alpine` le
02/12/2026 : 34 tables créées, sans erreur. Contraintes essayées avec des
données de test : email en double à la casse près, second consentement en
cours, même `id` en sentier et en spot, créneau à la demi-heure et tracé sans
altitude sont refusés ; la suppression d'un compte efface son consentement et
met à `NULL` l'auteur de son forçage.
