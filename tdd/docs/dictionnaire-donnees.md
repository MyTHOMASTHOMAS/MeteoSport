# Dictionnaire de données — MeteoSport

**Version :** v1.1 (02/12/2026), alignée sur le MCD et le MPD
**Statut :** proposé, à relire par l'équipe
**Sources :** CDC v1.3 (`tdd/docs/cdc/cahier-des-charges-v1.md`), CR-001,
specs `tdd/specs/*.md`, modèle du domaine `tdd/docs/uml/domain.puml` et
`tdd/docs/uml/domain/*.puml`, `ADR-002` (persistance), `ADR-003` (paramétrage),
`ADR-004` (sécurité), `ADR-005` (sources), [`mcd.md`](mcd.md),
[`mpd.md`](mpd.md).

> Ce document décrit chaque donnée de l'application : son nom, sa nature, son
> format, son caractère obligatoire, ses contraintes et sa source. Il ne crée
> aucune règle : chaque contrainte renvoie à une exigence, une règle, une spec
> ou un ADR. Les **codes** (`snake_case`) sont ceux du schéma SQL du MPD
> ([`mpd.sql`](mpd.sql)) ; `zone_id`, `creneau`, `type_donnee`, `auteur_id`,
> `expire_le` et `retire_le` sont en outre fixés par `ADR-002`.

---

## 1. Conventions

### 1.1 Types logiques

| Type | Signification | Type PostgreSQL proposé |
|---|---|---|
| `ID` | Identifiant interne, stable, attribué par l'application | `UUID` |
| `TEXTE(n)` | Chaîne de caractères, `n` = longueur maximale | `VARCHAR(n)` / `TEXT` |
| `ENTIER` | Nombre entier | `INTEGER` |
| `DÉCIMAL(p,s)` | Nombre décimal | `NUMERIC(p,s)` |
| `BOOLÉEN` | Oui / non | `BOOLEAN` |
| `INSTANT` | Date et heure avec fuseau | `TIMESTAMPTZ` |
| `DATE` | Jour calendaire | `DATE` |
| `ÉNUM(x)` | Valeur d'une liste fermée, voir § 5 | `TEXT` + `CHECK` |
| `POINT Z` | Position WGS 84 avec altitude | `geometry(PointZ, 4326)` |
| `LIGNE Z` | Tracé WGS 84, chaque point avec altitude | `geometry(LineStringZ, 4326)` |
| `SURFACE` | Emprise WGS 84 | `geometry(MultiPolygon, 4326)` |
| `JSON` | Valeur structurée | `JSONB` |

Coordonnées stockées en WGS 84 (`EPSG:4326`) ; longueurs et distances
calculées en RGR92 / UTM 40S (`EPSG:2975`) (`ADR-002`).

### 1.2 Colonnes du tableau

- **Obl.** : `O` obligatoire, `F` facultatif (`[0..1]` dans l'UML).
- **Nature** : `S` saisie, `I` importée, `R` reçue d'une source externe,
  `C` calculée, `P` paramétrée, `T` technique.

### 1.3 Unités

Longueurs, dénivelés, altitudes, houle et marée en **mètres** ; distances
affichées en km ; pluie en **mm** ; vent en **km/h** ; température en **°C** ;
VMA en **km/h** ; poids en **kg** ; taille en **cm** ; âge en **ans**
(`SPEC-CALC`, `SPEC-AUTH-06`).

---

## 2. Vue d'ensemble des entités

| Entité | Domaine | Persistée | Diagramme |
|---|---|---|---|
| Rôle | Comptes et profil | Oui (table de référence) | `comptes-profil.puml`, `mcd.md` |
| Sport | Comptes et profil | Oui (table de référence) | `mcd.md` |
| Compte | Comptes et profil | Oui | `comptes-profil.puml` |
| Rôles d'un compte | Comptes et profil | Oui | `comptes-profil.puml` |
| Consentement | Comptes et profil | Oui (avec historique) | `comptes-profil.puml` |
| Profil de forme | Comptes et profil | Oui | `comptes-profil.puml` |
| Classement des sports favoris | Comptes et profil | Oui | `comptes-profil.puml` |
| Jeton de réinitialisation | Comptes (technique) | Oui | `ADR-004` |
| Session | Comptes (technique) | Oui | `ADR-004` |
| Activité (sur-type) | Référentiels | Oui | `mcd.md` |
| Sentier | Référentiels | Oui | `referentiels-admin.puml` |
| Spot de pêche | Référentiels | Oui | `referentiels-admin.puml` |
| Point de jonction | Référentiels | Oui | `referentiels-admin.puml` |
| Point d'eau | Référentiels | Oui | `referentiels-admin.puml` |
| Parcours pilote | Référentiels | Oui | `referentiels-admin.puml` |
| Critère de sécurité | Référentiels | Oui | `referentiels-admin.puml` |
| Alias de source | Référentiels | Oui | `ADR-002` |
| Forçage d'état | Administration | Oui | `referentiels-admin.puml` |
| Alerte | Administration | Oui | `referentiels-admin.puml` |
| Zone météo | Météo | Copie rechargée au démarrage | `meteo.puml` |
| Source de données | Météo | Oui (catalogue, table de référence) | `meteo.puml`, `mcd.md` |
| Prévision horaire | Météo | Oui | `meteo.puml` |
| Relevé de pluie (historique) | Météo | Oui | `meteo.puml` |
| Vigilance officielle | Météo | Oui | `meteo.puml` |
| Données marines | Météo | Oui | `meteo.puml` |
| État de sentier reçu | Météo | Oui | `meteo.puml` |
| Information sans correspondance | Météo | Oui | `ADR-002` |
| Compteur d'appels | Météo (technique) | Oui | `ADR-005` |
| Paramètre métier | Règles fixes | Oui | `ADR-003` |
| Historique de paramètre | Règles fixes | Oui | `ADR-003` |
| Grille de règles | Règles fixes | Versionnée dans le dépôt | `trail-resultats.puml` |
| Objets calculés (§ 4) | Trail, pêche, comparateur | Non | `trail-*.puml`, `peche-comparateur.puml` |

---

## 3. Entités persistées

### 3.1 Comptes et profil

#### `role` et `sport` — Tables de référence

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `role.code_role` | Code du rôle | `TEXTE(30)` | O | P | Clé primaire ; valeurs `pratiquant`, `administrateur` | `REQ-106`, `mcd.md` |
| `role.libelle_role` | Libellé du rôle | `TEXTE(100)` | O | P | | |
| `sport.code_sport` | Code du sport | `TEXTE(30)` | O | P | Clé primaire ; valeurs `trail`, `peche` | `REQ-017`, `mcd.md` |
| `sport.libelle_sport` | Libellé du sport | `TEXTE(100)` | O | P | | |

Les valeurs sont insérées par la migration (`mpd.sql`).

#### `compte` — Compte

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant interne | `ID` | O | T | Clé primaire | `ADR-002` |
| `email` | Adresse électronique (identifiant de connexion) | `TEXTE(254)` | O | S | Unique (insensible à la casse) ; non modifiable | `SPEC-AUTH-01`, `comptes-profil.puml` |
| `mot_de_passe_empreinte` | Empreinte du mot de passe | `TEXTE(255)` | O | C | Jamais conservé ni affiché en clair ; robustesse minimale 8 caractères | `REQ-114`, `ADR-004` |
| `attestation_15_ans` | Attestation « 15 ans ou plus » | `BOOLÉEN` | O | S | Doit valoir `vrai` pour s'inscrire (`CHECK`) | `REQ-015` |
| `inscrit_le` | Date d'inscription | `INSTANT` | O | T | | `ADR-002`, `SPEC-AUTH-01` AC-6 |
| `cgu_version` | Version des CGU acceptées | `TEXTE(20)` | O | S | Inscription impossible sans acceptation | `R-14`, `REQ-020` |
| `cgu_acceptees_le` | Date d'acceptation des CGU | `INSTANT` | O | T | | `SPEC-AUTH-01` AC-6 |
| `echecs_connexion` | Échecs de connexion consécutifs | `ENTIER` | O | T | ≥ 0 ; remis à 0 après une connexion réussie | `REQ-114`, `SPEC-AUTH-04` |
| `bloque_jusqu_a` | Fin du blocage | `INSTANT` | F | C | Posé après 5 échecs, pour 15 min (valeurs provisoires) ; message neutre à chaque refus | `REQ-114`, `ADR-004` |

**Suppression** : efface immédiatement et définitivement les données
personnelles (rôles, consentement, profil, classement, jetons) par cascade ; les
forçages et l'historique des paramètres dont il est l'auteur sont conservés
avec `auteur_id = NULL` (« compte supprimé ») (`SPEC-AUTH-10`, `ADR-002`).

#### `compte_role` — Rôles d'un compte

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `compte_id` | Compte | `ID` | O | T | Clé étrangère `compte`, `ON DELETE CASCADE` | `ADR-002` |
| `code_role` | Rôle | `TEXTE(30)` | O | S | Clé étrangère `role` ; au moins un rôle par compte ; un administrateur ne se supprime pas en libre-service | `REQ-106`, `SPEC-AUTH-10` |

Clé primaire `(compte_id, code_role)`.

#### `consentement` — Consentement aux données de forme

Une ligne par octroi ; l'historique des dates est conservé (`SPEC-AUTH-05` cas 7).

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant | `ID` | O | T | Clé primaire | |
| `compte_id` | Compte | `ID` | O | T | Clé étrangère `compte`, `ON DELETE CASCADE` | `ADR-002` |
| `recueilli_le` | Date d'octroi | `INSTANT` | O | S | Recueilli dans le parcours de création, avant toute saisie de forme | `R-13`, `REQ-018` |
| `retire_le` | Date de retrait | `INSTANT` | F | S | Au plus un consentement en cours par compte (index unique partiel `WHERE retire_le IS NULL`) ; le retrait efface le profil de forme | `R-13`, `REQ-019` |

#### `profil_forme` — Profil de forme

N'existe qu'avec un consentement en cours (`R-13`). Toutes les valeurs sont
facultatives (`R-17`) ; une valeur hors plage plausible est refusée avec un
message (`REQ-016`).

| Code | Libellé | Type | Obl. | Nature | Plage plausible (provisoire) | Source |
|---|---|---|---|---|---|---|
| `compte_id` | Compte | `ID` | O | T | Clé primaire et étrangère `compte`, `ON DELETE CASCADE` | `ADR-002` |
| `age` | Âge (ans) | `ENTIER` | F | S | 15 – 100 | `SPEC-AUTH-06` |
| `poids` | Poids (kg) | `DÉCIMAL(4,1)` | F | S | 30 – 250 | `SPEC-AUTH-06` |
| `taille` | Taille (cm) | `DÉCIMAL(4,1)` | F | S | 120 – 230 | `SPEC-AUTH-06` |
| `vma` | VMA (km/h) | `DÉCIMAL(3,1)` | F | S | 6 – 25 | `SPEC-AUTH-06` |
| `modifie_le` | Dernière modification | `INSTANT` | O | T | | |

Plages à valider à la recette ; elles sont des paramètres métier (§ 6).

#### `classement_sport` — Classement des sports favoris

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `compte_id` | Compte | `ID` | O | T | Clé étrangère, `ON DELETE CASCADE` | |
| `code_sport` | Sport | `TEXTE(30)` | O | S | Clé étrangère `sport` ; les deux sports figurent une fois chacun | `REQ-017` |
| `rang` | Rang de préférence | `ENTIER` | O | S | 1 ou 2 ; unique par compte | `REQ-017` |

Clé primaire `(compte_id, code_sport)`.

Sert uniquement à départager trail et pêche quand leurs scores sont
équivalents (`R-12`).

#### `jeton_reinitialisation` — Jeton de réinitialisation du mot de passe

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant | `ID` | O | T | | |
| `compte_id` | Compte | `ID` | O | T | Clé étrangère, `ON DELETE CASCADE` ; unique (un seul jeton par compte) | `ADR-002`, `SPEC-AUTH-03`, `ADR-004` |
| `empreinte` | Empreinte SHA-256 du jeton | `TEXTE(64)` | O | C | Le jeton en clair n'est jamais stocké ; unique | `SPEC-AUTH-03`, `ADR-004` |
| `expire_le` | Expiration | `INSTANT` | O | C | Création + 30 min (provisoire) | `ADR-004` |

#### `session` — Session serveur (technique)

Table gérée par `connect-pg-simple` (`sid`, `sess`, `expire`). Pas de clé
étrangère vers `compte` ; les sessions d'un compte sont supprimées par requête
lors de la déconnexion de tous les appareils ou de la suppression du compte.
Inactivité maximale : 7 jours (provisoire) (`ADR-004`, `SPEC-AUTH-10` AC-4).

### 3.2 Référentiels internes

Chaque élément est repéré par son identifiant interne, distinct des alias des
sources externes. Un import met à jour l'élément existant, sans jamais le
supprimer ni le recréer ; aucun retrait d'élément en V1 (`SPEC-REF-04`,
`ADR-002`).

#### `activite` — Activité (sur-type de Sentier et Spot de pêche)

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant interne | `ID` | O | I | Clé primaire, partagée avec le sentier ou le spot | `SPEC-REF-01`, `SPEC-REF-02` |
| `type_activite` | Type d'activité | `ÉNUM(type_activite)` | O | I | Unique `(id, type_activite)` : une activité est soit un sentier, soit un spot | `R-11`, `mcd.md` |
| `nom` | Nom | `TEXTE(200)` | O | I | | `referentiels-admin.puml` |
| `maj_le` | Dernier import | `INSTANT` | O | T | | |

Les alertes et les alias désignent une activité par `activite_id`, avec une clé
étrangère vers cette table. L'import crée l'activité et son sous-type dans la
même transaction (`mpd.md` § 2.3).

#### `sentier` — Sentier (spécialise Activité)

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant interne | `ID` | O | I | Clé primaire ; clé étrangère `(id, type_activite)` vers `activite` | `SPEC-REF-01` |
| `type_activite` | Type d'activité | `ÉNUM(type_activite)` | O | T | Toujours `sentier` | `mpd.md` |
| `cotation` | Cotation officielle | `ÉNUM(cotation)` | O | I | Seule source de la difficulté ; le profil n'y influe pas | `R-20`, `REQ-032` |
| `trace` | Tracé avec altitudes | `LIGNE Z` | O | I | Chaque point porte son altitude ; tracé incomplet refusé ; situé à La Réunion | `SPEC-REF-01` cas 5, `SPEC-REF-04` cas 2 |
| `longueur` | Longueur (m) | `DÉCIMAL(9,1)` | O | C | Calculée en `EPSG:2975` | `ADR-002` |
| `denivele_positif` | Dénivelé positif (m) | `DÉCIMAL(7,1)` | O | C | ≥ 0 | |
| `denivele_negatif` | Dénivelé négatif (m) | `DÉCIMAL(7,1)` | O | C | ≥ 0 | |

`nom` et `maj_le` sont portés par `activite`.

*Dérivé* : `appartient_panel_pilote` — vrai si le sentier compose un parcours
pilote (non stocké).

#### `spot_peche` — Spot de pêche (spécialise Activité)

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant interne | `ID` | O | I | Clé primaire ; clé étrangère `(id, type_activite)` vers `activite` | `SPEC-REF-02` |
| `type_activite` | Type d'activité | `ÉNUM(type_activite)` | O | T | Toujours `spot_peche` | `mpd.md` |
| `position` | Position précise | `POINT Z` | O | I | Située à La Réunion ; sert au rattachement à une zone pour les prévisions et vigilances | `REQ-032`, `SPEC-REF-06` |
| `commune` | Commune | `TEXTE(100)` | F | I | | `referentiels-admin.puml` |
| `secteur_pluie_zone_id` | Secteur de pluie | `TEXTE(50)` | F | I | Référence une zone **sans clé étrangère** ; contrôlée au démarrage | `R-10`, `ADR-002` |

`nom` et `maj_le` sont portés par `activite`.

*Dérivé* : zone de sa position (calculée par `ST_Covers`, premier `zone_id`
par ordre lexicographique en cas de frontière) (`ADR-002`).

#### `point_jonction` et `jonction_sentier` — Point de jonction

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant | `ID` | O | I | | |
| `position` | Position | `POINT Z` | O | I | Sur le tracé de chaque sentier relié, à la tolérance de routage près | `ADR-007` |
| `jonction_sentier.jonction_id` / `.sentier_id` | Sentiers reliés | `ID` × 2 | O | I | Au moins 2 sentiers par jonction | `referentiels-admin.puml` |

#### `point_eau` et `point_eau_sentier` — Point d'eau

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant | `ID` | O | I | | `SPEC-REF-03` |
| `position` | Position | `POINT Z` | O | I | Refusé si trop éloigné du tracé de son sentier (distance paramétrée) | `SPEC-REF-03` cas 3 |
| `nom` | Nom | `TEXTE(200)` | F | I | | |
| `source_maj_le` | Date et heure de la source | `INSTANT` | F | I | Présente si source externe | `SPEC-REF-03` AC-4 |
| `point_eau_sentier.point_eau_id` / `.sentier_id` | Sentiers concernés | `ID` × 2 | O | I | Au moins 1 sentier | `ADR-002` |

Toujours présenté comme **indicatif**, avec l'avertissement `R-09` ; ne réduit
jamais la quantité d'eau à emporter.

#### `parcours_pilote` et `parcours_sentier` — Parcours pilote

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant | `ID` | O | I | | |
| `nom` | Nom | `TEXTE(200)` | O | I | Unique ; panel fermé : La Possession → Mafate, Roche Écrite, Piton des Neiges | `REQ-023` |
| `parcours_sentier.parcours_id` | Parcours | `ID` | O | I | Clé étrangère `parcours_pilote` | |
| `parcours_sentier.ordre` | Ordre du sentier dans le parcours | `ENTIER` | O | I | ≥ 1 ; clé primaire `(parcours_id, ordre)` : unique par parcours, composition ordonnée | `ADR-002` |
| `parcours_sentier.sentier_id` | Sentier | `ID` | O | I | Clé étrangère `sentier` ; un sentier peut figurer deux fois dans un parcours | |

#### `critere_securite` — Critère de sécurité

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant | `ID` | O | I | | `SPEC-REF-05` |
| `sentier_id` | Sentier | `ID` | O | I | Sentiers du panel pilote uniquement | `R-06`, `REQ-023` |
| `sensibilite` | Sensibilité | `TEXTE(100)` | O | I | Ex. radier, boue, ravine | `R-06` |
| `condition` | Condition de déclenchement | `JSON` | O | I | Grandeur, seuil, fenêtre ; un seul critère déclenché désactive le sentier | `R-02` |
| `zone_id` | Zone dédiée | `TEXTE(50)` | F | I | Sans clé étrangère (hypothèse d'équipe) | `ADR-002` |
| `valide_recette` | Validé à la recette | `BOOLÉEN` | O | I | Non validé ⇒ inactif | `SPEC-REF-05` AC-6 |

#### `alias_source` — Alias de source

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `source` | Source | `TEXTE(50)` | O | I | Clé étrangère `source` | `mcd.md` (ATTRIBUER) |
| `alias` | Identifiant donné par la source | `TEXTE(100)` | O | I | Clé primaire `(source, alias)` ; doublon refusé à l'import | `SPEC-REF-04` AC-9, cas 12 |
| `activite_id` | Élément interne (sentier ou spot) | `ID` | O | I | Clé étrangère `activite` | `mcd.md` (DÉSIGNER) |

### 3.3 Administration

#### `forcage_etat` — Forçage d'état d'un sentier

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant | `ID` | O | T | | |
| `sentier_id` | Sentier | `ID` | O | S | Clé étrangère `sentier` | `REQ-021` |
| `etat_force` | État forcé | `ÉNUM(etat_forcable)` | O | S | `ouvert` ou `fermé` | `R-08` |
| `pose_le` | Posé le | `INSTANT` | O | T | | `R-08` |
| `expire_le` | Échéance | `INSTANT` | F | S | `NULL` = sans limite | `ADR-002` |
| `retire_le` | Retiré le | `INSTANT` | F | S | Retrait manuel | `ADR-002` |
| `motif` | Motif | `TEXTE(500)` | O | S | Jamais montré à l'utilisateur | `R-08` |
| `auteur_id` | Auteur | `ID` | F | T | Clé étrangère `compte`, `ON DELETE SET NULL` | `ADR-002` |

*Dérivé* : `en_vigueur` = `retire_le IS NULL AND (expire_le IS NULL OR
expire_le > maintenant)`.
Faute de source automatique, la saisie manuelle de l'état d'un sentier est un
forçage comme les autres, et non un état reçu (`SPEC-ADMIN-02` AC-4). Un forçage remplace l'état reçu ; les critères de
sécurité s'appliquent même sur un sentier forcé `ouvert`.

#### `alerte` et `alerte_activite` — Alerte

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant | `ID` | O | T | | |
| `debut` | Début | `INSTANT` | O | S | | `R-11` |
| `expire_le` | Échéance | `INSTANT` | F | S | `NULL` = sans limite | `ADR-002` |
| `retire_le` | Retirée le | `INSTANT` | F | S | | `ADR-002` |
| `contenu` | Contenu | `TEXTE` | O | S | Forme non définie par le CDC (voir § 8) | `SPEC-ADMIN-03` |
| `alerte_activite.alerte_id` | Alerte | `ID` | O | S | Clé étrangère `alerte`, `ON DELETE CASCADE` | |
| `alerte_activite.activite_id` | Activité (sentier ou spot) | `ID` | O | S | Clé étrangère `activite` ; activités choisies une par une, jamais un secteur ; au moins une activité par alerte | `R-11` |

*Dérivé* : `en_cours`, même formule que le forçage, avec `debut ≤ maintenant`.
Une alerte ne désactive pas un sentier. Réserve naturelle marine et risque
requin sont des alertes ordinaires (`REQ-027`).

### 3.4 Météo et données externes

Toute donnée datée porte sa **date de mise à jour**, affichée à l'écran
(`REQ-104`). Sa *fraîcheur* (`courante`, `périmée`, `indisponible`) se calcule
avec l'âge maximal paramétré par type ; une donnée périmée n'est jamais
remplacée par une valeur inventée (`R-07`).

#### `zone_meteo` — Zone météo

Source de vérité : fichier GeoJSON versionné, lu au démarrage ; la base en
garde une copie rechargée à chaque démarrage (`ADR-002`, `ADR-003`).

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `zone_id` | Identifiant | `TEXTE(50)` | O | P | Clé primaire | `ADR-002` |
| `nom` | Nom | `TEXTE(200)` | O | P | | |
| `type_zone` | Type | `ÉNUM(type_zone)` | O | P | | `R-03` |
| `emprise` | Emprise | `SURFACE` | O | P | Deux zones ne se chevauchent pas (surface commune **et** plages d'altitude recouvrantes) | `SPEC-METEO-02` AC-3 |
| `altitude_min` | Altitude basse (m) | `ENTIER` | F | P | Plage `[min, max[` | `SPEC-METEO-02` cas 1 |
| `altitude_max` | Altitude haute (m) | `ENTIER` | F | P | `> altitude_min` | |

Point hors zone : météo indisponible, jamais celle d'une zone voisine.

#### `source` — Source de données (catalogue)

Une ligne par source retenue (`REQ-113`, `ADR-005`). Toutes les données reçues
et tous les alias désignent leur source par une clé étrangère vers cette table
(`mcd.md`, associations FOURNIR et ATTRIBUER).

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `code_source` | Code de la source | `TEXTE(50)` | O | P | Clé primaire | `mcd.md` |
| `producteur` | Producteur | `TEXTE(200)` | O | P | | `REQ-113` |
| `donnees_fournies` | Données fournies | `TEXTE` | O | P | | `REQ-113` |
| `frequence_maj` | Fréquence de mise à jour | `TEXTE(100)` | O | P | | `REQ-113` |
| `quotas` | Quotas | `TEXTE` | F | P | Description ; les plafonds appliqués sont des paramètres techniques (§ 6) | `ADR-005` |
| `conditions_utilisation` | Conditions d'utilisation | `TEXTE` | O | P | | `REQ-113` |
| `justification_fiabilite` | Justification de la fiabilité | `TEXTE` | O | P | | `REQ-113` |

#### `serie_meteo` — Prévision horaire

Une ligne par zone, créneau et type de donnée. Fenêtre glissante de 3 jours,
du jour même au surlendemain (`R-18`, `REQ-031`).

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `zone_id` | Zone | `TEXTE(50)` | O | R | Sans clé étrangère | `ADR-002` |
| `creneau` | Heure | `INSTANT` | O | R | Heure pleine (`CHECK`) | `ADR-002` |
| `type_donnee` | Type de donnée | `ÉNUM(type_donnee_meteo)` | O | R | Clé primaire `(zone_id, creneau, type_donnee)` ; une réception plus récente remplace | `SPEC-METEO-05` AC-5 |
| `valeur` | Valeur | `DÉCIMAL(7,2)` | O | R | Unité selon le type (§ 1.3) | |
| `source` | Source | `TEXTE(50)` | O | R | Clé étrangère `source` | `REQ-113` |
| `maj_le` | Date de mise à jour | `INSTANT` | O | R | | `REQ-104` |
| `nature_date` | Nature de la date | `TEXTE(10)` | O | R | `producteur` ou `reception` ; `reception` quand la source ne date pas sa donnée | `SPEC-METEO-06` cas 6 |

#### `historique_pluie` — Relevé de pluie

Même structure que `serie_meteo`, restreinte au type `pluie`. Alimenté par la
dernière prévision reçue pour chaque heure écoulée ; **jamais affiché** ;
purgé au-delà de la durée de conservation paramétrée (`R-10`,
`SPEC-METEO-05` AC-4 et AC-6, `ADR-005`).

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles |
|---|---|---|---|---|---|
| `zone_id` | Zone | `TEXTE(50)` | O | R | Sans clé étrangère ; clé primaire `(zone_id, creneau)` |
| `creneau` | Heure | `INSTANT` | O | R | Heure pleine |
| `hauteur` | Hauteur de pluie (mm) | `DÉCIMAL(6,2)` | O | R | ≥ 0 |
| `source` | Source | `TEXTE(50)` | O | R | Clé étrangère `source` (FOURNIR, `mcd.md`) |
| `maj_le` | Date de mise à jour | `INSTANT` | O | R | |
| `nature_date` | Nature de la date | `TEXTE(10)` | O | R | `producteur` ou `reception` ; `reception` quand la source ne date pas sa donnée |

#### `vigilance` — Vigilance officielle

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant | `ID` | O | T | Clé primaire, faute de clé naturelle connue | `mpd.md` |
| `zone_id` | Zone ou commune | `TEXTE(50)` | O | R | Sans clé étrangère | `SPEC-METEO-06` |
| `niveau` | Niveau | `ÉNUM(niveau_vigilance)` | O | R | Liste ouverte, sans `CHECK` tant que `SPEC-METEO-06` est ouvert | `R-19` |
| `debut` / `fin` | Période de validité | `INSTANT` | O / F | R | `fin > debut` | |
| `source` | Source | `TEXTE(50)` | O | R | Clé étrangère `source` | `mcd.md` (FOURNIR) |
| `maj_le` | Date de mise à jour | `INSTANT` | O | R | | `REQ-104` |
| `nature_date` | Nature de la date | `TEXTE(10)` | O | R | `producteur` ou `reception` ; `reception` quand la source ne date pas sa donnée | `SPEC-METEO-06` cas 6 |

*Dérivé* : `majeure` (niveau orange ou rouge, à confirmer) ⇒ verdict trail
jamais favorable, spot de pêche non favorable (`R-19`).

#### `donnees_marines` — Données marines

Série horaire sur 3 jours par spot (`SPEC-METEO-01`, `SPEC-REF-06` AC-5, `SPEC-PECHE-02`).

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles |
|---|---|---|---|---|---|
| `spot_id` | Spot | `ID` | O | R | Clé étrangère `spot_peche` |
| `creneau` | Heure | `INSTANT` | O | R | Heure pleine ; clé primaire `(spot_id, creneau)` |
| `houle` | Hauteur de houle (m) | `DÉCIMAL(4,2)` | F | R | ≥ 0 ; absente ⇒ critère écarté, jamais inventé |
| `vent` | Vent (km/h) | `DÉCIMAL(5,1)` | F | R | ≥ 0 |
| `hauteur_maree` | Hauteur de marée (m) | `DÉCIMAL(4,2)` | F | R | |
| `source` | Source | `TEXTE(50)` | O | R | Clé étrangère `source` (FOURNIR, `mcd.md`) |
| `maj_le` | Date de mise à jour | `INSTANT` | O | R | `REQ-104` |
| `nature_date` | Nature de la date | `TEXTE(10)` | O | R | `producteur` ou `reception` ; `reception` quand la source ne date pas sa donnée |

#### `etat_sentier_recu` — Information d'état de sentier

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `sentier_id` | Sentier | `ID` | O | R | Clé étrangère `sentier` | |
| `source` | Source | `TEXTE(50)` | O | R | Clé étrangère `source` ; clé primaire `(sentier_id, source)` : on garde la plus récente | `SPEC-REF-06` |
| `etat` | État reçu | `ÉNUM(etat_forcable)` | O | R | Entre sources, `fermé` l'emporte | `meteo.puml` |
| `maj_le` | Date de l'information | `INSTANT` | O | R | Conservé même périmé | `SPEC-REF-06` cas 3 |
| `nature_date` | Nature de la date | `TEXTE(10)` | O | R | `producteur` ou `reception` ; `reception` quand la source ne date pas sa donnée | `SPEC-METEO-06` cas 6 |

#### `info_sans_correspondance` — Information reçue sans correspondance

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `id` | Identifiant | `ID` | O | T | | |
| `source` | Source | `TEXTE(50)` | O | R | Clé étrangère `source` | |
| `alias` | Identifiant inconnu | `TEXTE(100)` | O | R | Consignée pour l'équipe, jamais affichée | `SPEC-REF-06` AC-2 |
| `contenu` | Contenu reçu | `JSON` | O | R | | |
| `recue_le` | Reçue le | `INSTANT` | O | T | | |

#### `compteur_appels` — Compteur quotidien d'appels par source

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `source` | Source | `TEXTE(50)` | O | T | Clé étrangère `source` ; clé primaire `(source, jour)` | `ADR-005` |
| `jour` | Jour | `DATE` | O | T | | |
| `nombre` | Appels effectués | `ENTIER` | O | T | Plafond × marge de sécurité ; résiste aux redémarrages | `SPEC-ARCH-05` AC-4 |

#### `panne_source` — Panne en cours d'une source pour un élément

Une ligne par source et par zone, spot ou sentier en panne. Elle est créée au
premier échec et supprimée au premier essai réussi ; un refus de quota met en
panne tous les éléments des sources qui partagent ce quota.

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `source` | Source | `TEXTE(50)` | O | T | Clé étrangère `source` ; clé primaire `(source, secteur_id)` | `P-18` |
| `type_donnee` | Type de donnée | `TEXTE(20)` | O | T | Type livré par la source | |
| `secteur_id` | Élément | `TEXTE(50)` | O | T | Zone, spot ou sentier ; sans clé étrangère | `P-19` |
| `depuis` | En panne depuis | `INSTANT` | O | T | Premier échec, gardé jusqu'à la fin de la panne | |

### 3.5 Paramétrage

#### `parametre` — Paramètre métier

| Code | Libellé | Type | Obl. | Nature | Contraintes / règles | Source |
|---|---|---|---|---|---|---|
| `cle` | Clé | `TEXTE(100)` | O | P | Clé primaire, ex. `pluies.duree_conservation` | `ADR-003` |
| `domaine` | Domaine | `ÉNUM(domaine_parametre)` | O | P | | |
| `valeur` | Valeur typée | `JSON` | O | P | Validée par `Zod` : type, bornes, cohérence croisée | `ADR-003` |
| `unite` | Unité | `TEXTE(20)` | F | P | | |
| `borne_min` / `borne_max` | Bornes de validité | `DÉCIMAL` | F | P | Valeurs strictement positives pour durées, âges, seuils | `SPEC-ARCH-05` cas 3 |
| `libelle` | Libellé | `TEXTE(200)` | O | P | | |

Démarrage refusé si un paramètre du catalogue manque (`ADR-003`).

#### `historique_parametre` — Historique d'un paramètre

| Code | Libellé | Type | Obl. | Contraintes / règles |
|---|---|---|---|---|
| `id` | Identifiant | `ID` | O | |
| `cle` | Paramètre | `TEXTE(100)` | O | Clé étrangère `parametre` |
| `ancienne_valeur` / `nouvelle_valeur` | Valeurs | `JSON` | O | |
| `motif` | Motif | `TEXTE(500)` | O | |
| `modifie_le` | Date | `INSTANT` | O | |
| `auteur_id` | Auteur | `ID` | F | `ON DELETE SET NULL` |

#### Grille de règles (fichiers versionnés)

Grilles nommées (générale, équipement, barème pêche, comparateur, temps,
quantités), chacune avec `version`, `reference_publique` et
`validee_par_client_le`. Règles fixes : même entrée, même sortie ; une IA ne
fait jamais ces calculs (`R-05`, `REQ-107`).

---

## 4. Données calculées (non persistées)

Produites à la demande par les moteurs de calcul (`ADR-008`) ; elles ne sont
pas stockées.

| Objet | Données | Règles clés | Source |
|---|---|---|---|
| **Recherche trail** (saisie) | date (jour même), mode (`depart_arrivee`, `distance`, `niveau`), point de départ, point d'arrivée [0..1], heure de départ (défaut : maintenant), type de sortie (`aller_simple`, `aller_retour`), dénivelé accepté, difficulté maximale [0..1], distance ou niveau souhaité [0..1] | Jour même uniquement | `R-18`, `REQ-010`, `SPEC-TRAIL-01`, `SPEC-TRAIL-04` |
| **Contrainte bloquante** | contrainte en cause, dénivelé minimal nécessaire [0..1] | Accompagne un parcours proche réalisable | `SPEC-TRAIL-03` |
| **Trajet** (choisi / conseillé) | /longueur, /dénivelés, /difficulté, /temps de parcours, /heure d'arrivée | Difficulté = cotation officielle ; conseillé : panel pilote seulement | `R-01`, `R-20` |
| **Tronçon** | sens (`aller`, `retour`), longueur, dénivelés, /heure estimée de passage, zone traversée, prévision | Météo de la zone à l'heure de passage | `R-03` |
| **État au passage** | état (`ouvert`, `fermé`, `désactivé`, `inconnu`), date de l'information [0..1] | Forçage prime ; critère déclenché ⇒ désactivé | `R-02`, `R-08` |
| **Verdict** | niveau (`favorable`, `défavorable`, `à_risque`), critères en cause, critères non évaluables, verdict incomplet, mention « indicatif, sentier non calibré », alerte de vigilance | Valeur la plus grave ; critère non évaluable ⇒ au moins défavorable | `R-19`, `REQ-029` |
| **Quantités à emporter** | eau (L), nourriture, minimum seulement (oui/non) | Chaleur ⇒ plus d'eau ; points d'eau sans effet | `R-05`, `R-09`, `REQ-013` |
| **Liste d'équipement** | articles de base, articles déclenchés avec motifs | Grille pluie, soleil, température, vent | `REQ-012` |
| **Explication** | texte, rédigée par (`ia`, `texte_type`) | Reformule, ne calcule rien | `REQ-009`, `ADR-009` |
| **Tracé validé** | validé le, empreinte des critères de recherche | Un seul tracé ; toute modification annule | `SPEC-GPX-01` |
| **Fichier GPX** | trace aller/retour avec altitudes, points d'eau avec avertissement, date et heure de préparation | Ni donnée personnelle ni temps estimé ; format standard | `REQ-110`, `ADR-010` |
| **Recherche pêche** (saisie) | date (jour même), point de départ, créneau sur place, heure de début (défaut : maintenant) | Trajet en plus du créneau | `REQ-025` |
| **Évaluation d'un spot** | rang, score, statut (`favorable`, `non_favorable`), distance, tendance de marée (`montante`, `descendante`, `étale`), solunaire, critères écartés, justification | Vigilance majeure ⇒ non favorable | `REQ-024` |
| **Clarté de l'eau** | estimation ou « indisponible » | Estimation, jamais de valeur de remplacement | `R-10` |
| **Comparaison du jour** | date, temps disponible, point de départ, score trail, score pêche, /activité la plus propice [0..1], aucune sortie recommandée, justification | Écart sous le seuil ⇒ classement des favoris | `R-12`, `REQ-028` |
| **Profil effectif** | âge, poids, taille, VMA (saisis ou par défaut), défauts appliqués, /niveau | Valeur absente ⇒ défaut + avertissement | `R-17`, `R-20` |

---

## 5. Listes de valeurs

| Liste | Valeurs | Source |
|---|---|---|
| `role` | `pratiquant`, `administrateur` (table `role`) | `comptes-profil.puml` |
| `sport` | `trail`, `peche` (table `sport`) | `REQ-017` |
| `type_activite` | `sentier`, `spot_peche` | `R-11` |
| `cotation` | Cotation officielle des sentiers du référentiel importé | `REQ-032` |
| `etat_forcable` | `ouvert`, `ferme` | `R-08` |
| `etat_passage` | `ouvert`, `ferme`, `desactive_securite`, `inconnu` | `trail-recherche.puml` |
| `type_zone` | `commune`, `secteur_altitude`, `station` | `R-03`, `REQ-108` |
| `type_donnee_meteo` | `pluie`, `vent`, `temperature`, `ensoleillement` | `meteo.puml` |
| `niveau_vigilance` | Niveaux de la source officielle | `SPEC-METEO-06` |
| `fraicheur` | `courante`, `perimee`, `indisponible` | `R-07` |
| `niveau_verdict` | `favorable`, `defavorable`, `a_risque` | `R-19` |
| `statut_spot` | `favorable`, `non_favorable` | `peche-comparateur.puml` |
| `tendance_maree` | `montante`, `descendante`, `etale` | `peche-comparateur.puml` |
| `mode_recherche` | `depart_arrivee`, `distance`, `niveau` | `REQ-010` |
| `type_sortie` | `aller_simple`, `aller_retour` | `SPEC-TRAIL-01` |
| `sens_troncon` | `aller`, `retour` | `trail-recherche.puml` |
| `redacteur_explication` | `ia`, `texte_type` | `ADR-009` |
| `domaine_parametre` | `CALC`, `GPX`, `METEO`, `TRAIL`, `AUTH` | `ADR-003` |

---

## 6. Catalogue des paramètres

| Clé proposée | Libellé | Catégorie | Valeur provisoire | Source |
|---|---|---|---|---|
| `trail.paliers_vma` | Paliers de VMA ↔ plages de durée cible | Métier | Paliers continus croissants, à la recette | `R-20`, `SPEC-TRAIL-04` |
| `profil.valeurs_defaut` | Âge, poids, taille, VMA par défaut | Métier | À la recette ; VMA dans un palier valide | `R-17`, `SPEC-CALC-02` |
| `profil.plages_plausibles` | Plages plausibles du profil | Métier | 15–100 ans, 30–250 kg, 120–230 cm, 6–25 km/h | `REQ-016`, `SPEC-AUTH-06` |
| `comparateur.seuil_equivalence` | Seuil d'équivalence trail / pêche | Métier | À la recette | `R-12`, `SPEC-COMP-03` |
| `meteo.age_max.<type>` | Âge maximal par type (prévisions, marines, vigilances, état des sentiers, points d'eau) | Métier | À la recette | `R-07`, `REQ-115` |
| `pluies.fenetre_recente` | Fenêtre des pluies récentes | Métier | À la recette | `R-10`, `SPEC-CALC-06` |
| `pluies.duree_conservation` | Conservation de l'historique des pluies | Métier | À la recette | `SPEC-METEO-05` AC-6 |
| `calc.pourcentage_vma_allure` | Pourcentage de VMA de l'allure | Métier | À la recette | `SPEC-CALC-01` |
| `calc.distance_max_point_eau` | Distance max point d'eau – tracé | Métier | À la recette | `SPEC-REF-03`, `SPEC-CALC-05` |
| `gpx.points_max` | Nombre maximal de points d'une trace | Métier | À la recette | `SPEC-GPX-03` |
| `gpx.tolerance_ecart` / `gpx.tolerance_distance` | Tolérances de simplification | Métier | 10 m / 2 % | `SPEC-GPX-03` |
| `auth.echecs_max` / `auth.duree_blocage` | Blocage de connexion | Technique | 5 échecs / 15 min | `REQ-114`, `ADR-004` |
| `auth.inactivite_session` | Inactivité d'une session | Technique | 7 jours | `ADR-004` |
| `auth.validite_lien` | Validité du lien de réinitialisation | Technique | 30 min | `ADR-004` |
| `sources.<source>.plafond` / `sources.marge` | Quotas des sources | Technique | Plafond par source, marge 90 % | `ADR-005` |
| `routage.*` | Distance max d'un point saisi, tolérance de jonction, chemins explorés | Technique | Au déploiement | `ADR-007` |
| `ia.active` / `ia.delai_attente` | Explications par IA | Technique | `false` / 4 000 ms | `ADR-009` |

Paramètres métier en base (`parametre`), paramètres techniques en variables
d'environnement validées par `Zod` au démarrage (`ADR-003`).

---

## 7. Règles d'intégrité transverses

1. **Références aux zones sans clé étrangère** : `spot_peche.secteur_pluie_zone_id`,
   `critere_securite.zone_id`, `serie_meteo.zone_id`, `historique_pluie.zone_id`
   et `vigilance.zone_id` sont contrôlés par l'application au démarrage ; une
   zone retirée ne bloque pas le démarrage et la référence est signalée
   (`SPEC-METEO-02` AC-5, `ADR-002`).
2. **Unicités** : `lower(compte.email)` ; `(source, alias)` ; `(zone_id, creneau,
   type_donnee)` ; `(zone_id, creneau)` des pluies ; `(spot_id, creneau)` ;
   `(sentier_id, source)` ; `(parcours_id, ordre)` ; `(compte_id, rang)` ;
   `(source, jour)` ; un consentement en cours par compte.
3. **Cascade de suppression d'un compte** : rôles, consentements, profil,
   classement, jetons ; sessions supprimées par requête ; `auteur_id` des
   forçages et de l'historique des paramètres mis à `NULL` (`ADR-002`).
4. **Activité d'un forçage ou d'une alerte** : `retire_le IS NULL AND
   (expire_le IS NULL OR expire_le > maintenant)`, `maintenant` venant de
   `Horloge.maintenant()` (`ADR-002`, `ADR-011`).
5. **Import** : mise à jour en place, jamais suppression-recréation ; forçages
   et alertes conservés (`SPEC-REF-04` AC-4).
6. **Cloisonnement** : un utilisateur ne lit, modifie, exporte ou supprime que
   ses propres données (`REQ-105`) ; export dans un format ouvert, avec toutes
   les données personnelles du compte (`REQ-019`, `SPEC-AUTH-09`).

---

## 8. Points ouverts

| Point | Effet sur le dictionnaire | Source |
|---|---|---|
| `ZO-26` — conservation des données personnelles après suppression | Peut remplacer la cascade du consentement par une table de preuve anonymisée | CDC §11, `ADR-002` |
| Contenu d'une alerte non défini | `alerte.contenu` reste un texte libre | `SPEC-ADMIN-03` |
| Seuil « vigilance majeure » | Niveaux à confirmer selon la source officielle | `SPEC-METEO-06` |
| Valeurs provisoires des paramètres | À arrêter à la recette | `ADR-003`, CR-001/§6 |
| `ADR-003` décrit l'option C (paramètres modifiables par l'administrateur) alors que l'équipe a choisi l'option B, sans écran de paramètres | `parametre` et `historique_parametre` suivent le texte d'`ADR-003` ; à revoir si l'ADR est mis à jour | `ADR-003`, `REQ-023` |
| Codes et types SQL | Fixés par le MPD (`mpd.sql`), à confirmer par la première migration `node-pg-migrate` | `ADR-002`, `mpd.md` |
