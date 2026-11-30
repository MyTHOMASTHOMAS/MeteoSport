# ADR-002 — Persistance des données, géométries et historique interne des pluies

**Statut :** proposé
**Date :** 25/11/2026
**Décidé par :** TiBenoit, MaxLaMenace, Ivan

---

## Contexte

L'application doit conserver, sur le poste de démonstration, trois familles de
données de nature différente.

**1. Données relationnelles**

- *Comptes* : identifiant, mot de passe non réversible, rôle, attestation d'âge,
  date d'inscription et date d'acceptation des CGU (`SPEC-AUTH-01` AC-6),
  compteur d'échecs et blocage portés par le compte (`SPEC-AUTH-04`), jetons
  de réinitialisation (empreinte SHA-256 et date d'expiration, `SPEC-AUTH-03`,
  `ADR-004`), profil et classement des sports (`REQ-015` à `REQ-017`,
  `SPEC-AUTH-06`, `SPEC-AUTH-07`), consentement et historique de ses dates
  d'octroi et de retrait (`SPEC-AUTH-05` cas 7). La suppression d'un compte
  efface immédiatement et définitivement ses données personnelles
  (`SPEC-AUTH-10`). Les sessions serveur qu'il faut pouvoir fermer sur tous les
  appareils (`SPEC-AUTH-10` AC-4) relèvent d'`ADR-004`.
- *Référentiels* (`REQ-014`, `REQ-023`, `REQ-032`, `SPEC-REF-01` à `05`) :
  sentiers, spots, points d'eau rattachés à un ou plusieurs sentiers (avec date
  de mise à jour de source si source externe : `SPEC-REF-03` AC-4, `SPEC-REF-04`
  AC-11), critères de sécurité des sentiers pilotes et leur statut de
  validation à la recette (`SPEC-REF-05` AC-6), composition **ordonnée** des
  parcours pilotes, alias de sources (identifiants donnés par les sources,
  uniques : `SPEC-REF-04` AC-9). Chaque élément est identifié par son identifiant
  interne (`SPEC-REF-01`, `SPEC-REF-04`, `SPEC-REF-06`), distinct des alias de
  sources externes (`SPEC-REF-04` AC-9).
- *Administration* : forçages d'état (valeurs forçables `ouvert` et `fermé`)
  avec auteur, date, motif et durée fixée ou sans limite (`REQ-021`, `R-08`,
  `SPEC-ADMIN-02`), saisie manuelle de l'état faute de source (`SPEC-ADMIN-02`
  AC-4) ; alertes rattachées à une ou plusieurs activités, avec une durée
  (`REQ-022`, `R-11`, `SPEC-ADMIN-03`).
- *Données externes datées* : dernier état reçu pour chaque sentier, conservé
  même périmé (`SPEC-REF-06` cas 3) ; séries horaires 3 jours des données
  marines de chaque spot (`SPEC-REF-06` AC-5, `SPEC-METEO-03`, `ADR-005`) ;
  vigilances officielles datées par zone/commune (`R-19`, `SPEC-METEO-06`,
  `ADR-005`) ; informations reçues sans correspondance, consignées pour
  l'équipe (`SPEC-REF-06` AC-2).
- *Paramétrage* : tables des paramètres scalaires et de leur historique,
  hébergées par le SGBD en conséquence d'`ADR-003` (Option C retenue).

**2. Géométries avec altitudes**

Tracés des sentiers (chaque point porte son altitude ; un tracé incomplet est
refusé à l'import : `SPEC-REF-01` cas 5, `SPEC-REF-04` cas 9), jonctions, points
d'eau, positions des spots, emprises des zones météo avec plage d'altitude
éventuelle (`SPEC-METEO-02`).

**3. Séries temporelles par zone et par heure**

- Historique interne des pluies (`R-10`, `SPEC-METEO-05`) : un créneau reçu
  plusieurs fois ne garde que la donnée la plus récente (AC-5), les données
  plus anciennes que la durée de conservation paramétrée sont supprimées (AC-6),
  l'historique n'est jamais affiché (AC-4).
- Prévisions reçues (`SPEC-METEO-04` AC-4), dont la **dernière prévision
  reçue** retenue pour l'historique interne des pluies (`ADR-005` point 4,
  faute d'observations gratuites, sous réserve de la revue client `REQ-113` /
  `SPEC-METEO-01` et `SPEC-METEO-05`).

**Opérations spatiales demandées par les specs**

- vérifier à l'import qu'un élément est situé à La Réunion (`SPEC-REF-04` cas 2) ;
- refuser un point d'eau trop éloigné du tracé de son sentier (`SPEC-REF-03`
  cas 3) ;
- refuser au démarrage un paramétrage dont deux zones se chevauchent, un
  chevauchement étant **un même point, position et altitude comprises,
  appartenant à deux zones**, y compris quand une zone en contient une autre
  (commune entière + secteur de cette commune) (`SPEC-METEO-02` cas 3, AC-3) ;
- rattacher chaque point d'un tracé (selon sa position et son altitude) et
  chaque spot de pêche (selon sa `position précise`, pour les prévisions et
  vigilances) à au plus une zone (`SPEC-METEO-02` AC-1, `SPEC-REF-06`), et
  couper un tracé à chaque changement de zone (cas 5) ;
- trouver les sentiers et points d'eau proches d'une position (routage,
  parcours proche : `ADR-007`).

**Contraintes**

- coût nul, outils gratuits (`REQ-102`) ;
- démonstration de bout en bout en local, sans mise en ligne (`REQ-111`) ;
- tests automatisés reproductibles, y compris sur un poste neuf (`ADR-001`,
  `ADR-011`) ;
- une zone peut être retirée du paramétrage alors qu'un spot ou un critère la
  désigne encore, **sans bloquer le démarrage** (`SPEC-METEO-02` AC-5) ;
- une mise à jour d'un sentier par import conserve son forçage et ses alertes, et
  une mise à jour d'un spot conserve ses alertes (`SPEC-REF-04` AC-4).

**Ordre de grandeur des volumes** (hypothèse équipe, découpage météo non encore
fixé) : quelques centaines de sentiers, une centaine de zones météo au plus.
Historique des pluies : 100 zones × 24 h × 30 jours ≈ 72 000 lignes. Prévisions :
100 zones × 72 créneaux ≈ 7 200 lignes par type de donnée. Les volumes sont
faibles : aucune option n'est éliminée pour une raison de performance.

## Options envisagées

### Option A — PostgreSQL + extension PostGIS

| | |
|---|---|
| Ce qu'elle apporte | Un seul moteur pour les trois familles de données. Types géométriques 3D (`LINESTRING Z`, `POINT Z`), index spatiaux, fonctions de position, distance et intersection pour les contrôles d'import et le rattachement spatial des spots (`libs/`). Contraintes d'intégrité : clés étrangères, unicité des alias, unicité `(zone_id, creneau, type_donnee)` avec écrasement par la donnée la plus récente. Transactions sûres avec écritures concurrentes (requêtes utilisateurs et rafraîchissement météo en parallèle). Libre et gratuit. |
| Ce qu'elle coûte | Un service à installer et à démarrer en local : en pratique un conteneur, ce qui ajoute une dépendance à l'outillage retenu par `ADR-001`. Les tests d'intégration ont besoin d'une base réelle (conteneur de test). Une compétence SQL spatial est nécessaire dans l'équipe. |
| Ce qu'elle rend difficile plus tard | Peu de choses. Elle laisse ouverte l'extension pgRouting pour `ADR-007` et le passage à un hébergement réel si la démonstration convainc. Risque : laisser migrer de la logique métier dans le SQL, au détriment des moteurs purs d'`ADR-008`. |

### Option B — SQLite + extension SpatiaLite

| | |
|---|---|
| Ce qu'elle apporte | Base dans un simple fichier, sans serveur : rien à installer, démarrage instantané, tests sur base en mémoire très rapides. Fonctions spatiales comparables à PostGIS pour la plupart des besoins listés. Libre et gratuit. |
| Ce qu'elle coûte | Le chargement de l'extension SpatiaLite dépend de la plateforme et du pilote du langage : fragile sous Windows et selon le framework retenu (`ADR-001`). Un seul écrivain à la fois : acceptable pour une démo mono-utilisateur, à surveiller avec le rafraîchissement météo en tâche de fond. Outillage 3D moins mûr (découpage par altitude à écrire). |
| Ce qu'elle rend difficile plus tard | Le passage à plusieurs utilisateurs simultanés ou à un hébergement réel impose une migration de moteur. Pas d'équivalent de pgRouting : le routage serait forcément codé dans l'application. |

### Option C — Base relationnelle sans extension spatiale, géométries calculées dans le code

| | |
|---|---|
| Ce qu'elle apporte | Les géométries sont stockées sous forme de texte (GeoJSON) ; tous les calculs spatiaux sont faits par une bibliothèque de géométrie dans l'application. Cohérent avec l'esprit d'`ADR-008` : les calculs restent des fonctions testables sans base. Le choix du moteur de base devient libre. |
| Ce qu'elle coûte | Pas d'index spatial : chaque recherche de proximité charge toutes les géométries en mémoire (tenable aux volumes actuels). Les contrôles d'import (position, distance point d'eau – tracé), de chevauchement et le découpage par zone sont à écrire et à tester par l'équipe au lieu d'être fournis. Aucune garantie en base qu'une géométrie stockée est valide. |
| Ce qu'elle rend difficile plus tard | Toute croissance du référentiel ou toute nouvelle requête spatiale ajoute du code maison. Revenir vers une base spatiale impose de reprendre le stockage et les requêtes. |

## Décision

Nous retenons **PostgreSQL avec PostGIS** comme base unique pour les données
relationnelles, les géométries avec altitudes et les séries temporelles par
zone, lancé localement comme service du Docker Compose d'`ADR-001`.

**Sous-décision — Accès aux données et migrations :** les requêtes s'écrivent
en **SQL direct paramétré avec le pilote `pg`**, et le schéma est versionné par
des **migrations SQL exécutées avec `node-pg-migrate`** (outillage libre et
gratuit `npm` à coût nul, `REQ-102`).

## Raisons

- **Les contrôles spatiaux d'import et de persistance sont des exigences, pas un confort.**
  Le contrôle de position à La Réunion à l'import (`SPEC-REF-04` cas 2), la
  distance d'un point d'eau à son tracé (`SPEC-REF-03` cas 3) et le rattachement
  des spots par `position précise` aux zones météo (`SPEC-METEO-02` AC-1,
  `SPEC-REF-06`) s'écrivent directement en requêtes PostGIS côté `libs/`. En
  revanche, les calculs géométriques purs sans base de données au démarrage —
  vérification de non-chevauchement des zones (`SPEC-ARCH-05`, `SPEC-METEO-02`
  AC-3) et découpage du graphe en mémoire (`ADR-007`) — restent dans `domain/`
  (zéro I/O, `SPEC-ARCH-02`).
- **Les altitudes font partie de la géométrie.** Les coordonnées Z des tracés et
  points sont stockées nativement en 3D (`EPSG:4326`) dans PostGIS et restituées
  au graphe en mémoire (`ADR-007`) qui réalise au démarrage le découpage des
  arêtes par emprise et plage d'altitude.
- **La base garantit ce qui est stable.** Unicité des alias, en filet de
  sécurité derrière le contrôle de l'import (`SPEC-REF-04` AC-9, voir
  « Import des référentiels »), unicité `(zone_id, creneau, type_donnee)` qui
  garantit qu'un créneau ne garde que la donnée la plus récente pour chaque
  type (`SPEC-METEO-05` AC-5), effacement des données
  personnelles d'un compte en cascade (`SPEC-AUTH-10`). Ce qui peut légitimement
  devenir invalide (références aux zones météo) n'est volontairement pas confié
  à la base : voir « Conséquences acceptées ».
- **Pas besoin d'une base dédiée aux séries temporelles.** Aux volumes estimés,
  une table indexée sur `(zone_id, creneau, type_donnee)` et une suppression
  périodique ciblée suffisent ; une extension comme TimescaleDB serait un coût
  sans gain.
- **SpatiaLite écartée pour sa fragilité d'installation**, pas pour ses
  fonctions : la démo doit se lancer sur un poste neuf sans manipulation
  (`REQ-111`), et le chargement de l'extension est le point qui casse le plus
  souvent selon la plateforme.
- **Coût nul respecté** (`REQ-102`) : PostgreSQL et PostGIS sont libres et
  gratuits.

## Conséquences acceptées

**Lancement et outillage**

- Un service PostgreSQL doit tourner pour lancer l'application et les tests
  d'intégration : c'est un service du Docker Compose d'`ADR-001`, dont l'image
  fixe les versions de PostgreSQL et de PostGIS. Les tests d'intégration
  utilisent la même image (`ADR-011`).
- **Accès aux données et migrations (`pg` + `node-pg-migrate`)** : Express 5
  (`ADR-001`) ne fournit ni outil de migration ni couche d'accès aux données.
  Les requêtes s'appuient sur du **SQL direct paramétré via le pilote `pg`**
  (exploitant nativement les types géométriques 3D et fonctions PostGIS sans
  contournement d'ORM, avec résultats validés/typés selon `ADR-012`), et le
  schéma évolue via des **migrations SQL versionnées jouées par
  `node-pg-migrate`** (paquet Node/`npm` utilisant `pg`, sans binaire système à
  installer dans les conteneurs, exécuté au déploiement local et au début de la
  suite d'intégration d'`ADR-011`).
- Le pilote `pg` renvoie les géométries en binaire (WKB) : les requêtes les
  convertissent en GeoJSON (`ST_AsGeoJSON`) avant de les passer aux moteurs de
  calcul d'`ADR-008`.
- Les sessions retenues par `ADR-004` sont stockées dans cette base
  (`connect-pg-simple`).

**Ce que la base garantit, et ce qu'elle ne garantit pas**

- **Les références aux zones météo ne sont pas des clés étrangères.** Un spot
  (via son `secteur de pluie` facultatif `R-10`, distinct de son rattachement
  calculé par `position précise` pour les prévisions et vigilances), un critère
  de sécurité et l'historique des pluies désignent une zone par son identifiant.
  Une clé étrangère bloquerait le rechargement du paramétrage ou effacerait la
  référence, alors que les specs demandent de démarrer et de signaler la
  référence devenue invalide (`SPEC-METEO-02` AC-5, `SPEC-REF-02` cas 6,
  `SPEC-REF-05` cas 6). Ces références sont contrôlées par l'application au
  démarrage. L'historique d'une zone retirée n'est plus alimenté ni utilisé
  (`SPEC-METEO-05` cas 5) et disparaît avec la purge.
- **La cascade à la suppression d'un compte ne vise que ses données
  personnelles** (profil, attestation, dates d'inscription et d'acceptation des
  CGU, consentement et son historique daté `SPEC-AUTH-05` cas 7, classement,
  rôles, jetons de réinitialisation). Ce schéma reste **réversible** tant que
  `ZO-26` (durées de conservation post-suppression) et les confirmations de
  recette (`SPEC-AUTH-01`/`05`/`09`, `SPEC-REF-01`–`06`, `SPEC-METEO-02`)
  restent ouvertes : si `ZO-26` impose de conserver une preuve du consentement
  après suppression du compte, une table de preuve anonymisée détachée du
  compte (sans clé étrangère) remplacera la suppression en cascade de cet
  historique (`ADR-004`). Les sessions n'en font pas partie : la table de
  `connect-pg-simple` n'est pas reliée au compte par une clé étrangère.
  `ADR-004` les supprime par une requête dans la même transaction, et refuse de
  toute façon une session dont le compte n'existe plus. Les forçages créés par un administrateur ne sont pas
  effacés avec son compte : `auteur_id` utilise `ON DELETE SET NULL`, avec
  repli technique non personnel « compte supprimé » côté administration
  (`SPEC-ADMIN-02` AC-5, `SPEC-AUTH-10` ; la même règle s'applique à l'`auteur`
  de l'historique des paramètres d'`ADR-003`). Ce choix technique reste
  réversible si `ZO-26` impose plus tard une autre règle.
- **Durée « sans limite » et retrait des forçages `R-08` et alertes `R-11`**
  (`SPEC-ADMIN-02` et `SPEC-ADMIN-03`, « Ce qui n'est pas défini ») : les tables
  des forçages et des alertes portent une colonne `expire_le TIMESTAMPTZ NULL`
  (`NULL` = sans limite, actif jusqu'au retrait) et une colonne
  `retire_le TIMESTAMPTZ NULL` (traçabilité du retrait manuel par
  l'administrateur). Un forçage ou une alerte est actif à l'instant `maintenant`
  (fourni par `Horloge.maintenant()`, `ADR-011`) lorsque
  `retire_le IS NULL AND (expire_le IS NULL OR expire_le > maintenant)`.

**Import des référentiels** (format : `ADR-007`)

- Un import **met à jour** l'élément existant, repéré par son identifiant
  interne (distinct des alias de sources externes, `SPEC-REF-04` AC-9,
  `SPEC-REF-06`) ; il ne le supprime jamais pour le recréer. Sinon, la cascade
  effacerait le forçage et les alertes d'un sentier, ainsi que les alertes d'un
  spot, que `SPEC-REF-04` AC-4 impose de conserver.
- **Doublons d'alias** : pour un doublon intra-fichier (`SPEC-REF-04` cas 12),
  l'import repère les collisions sur tout le fichier avant d'écrire et refuse
  **les deux** alias sans bloquer les éléments (la contrainte `UNIQUE` en base
  ne sert que de filet). En cas de conflit **inter-imports** (`SPEC-REF-04`
  cas 12 bis : un nouveau fichier attribue à un élément `B` un alias déjà porté
  en base par un autre élément `A`), l'import détecte la collision avant
  écriture, **refuse uniquement le nouvel alias sur `B`** (motif « alias déjà
  utilisé par un autre élément en base »), conserve l'alias existant sur `A` et
  charge `B`.
- **Aucun retrait ni suppression d'élément du référentiel en V1** (`SPEC-REF-04`
  cas limites 6 et 13) : aucun import explicite de retrait ni marqueur « retiré »
  n'existe en base ; un élément absent d'un nouveau fichier reste inchangé et
  est signalé au compte rendu, et la fermeture durable d'un sentier passe par
  le forçage administrateur à `fermé` sans limite (`REQ-021`, `R-08`,
  `SPEC-ADMIN-02`).
- Le contrôle « position à La Réunion » (`SPEC-REF-04` cas limite 2,
  Contrainte 4) s'appuie sur un **polygone de référence officiel libre** de
  l'île (ex. contour IGN Admin-Express sous licence ouverte Etalab 2.0, ou
  extrait OpenStreetMap ODbL), **figé et versionné en GeoJSON dans le dépôt**
  comme référentiel statique (sans dépendance réseau, coût nul `REQ-102`,
  exécution locale `REQ-111`) et documenté au catalogue des sources (`REQ-113`,
  `ADR-005`).

**Zones météo et découpage des tracés**

- **Source de vérité des zones** : le paramétrage (`ADR-003`). La base en garde
  une copie rechargée **au démarrage** pour les requêtes spatiales de `libs/`
  (notamment le rattachement des spots par `position précise`).
- **Répartition nette `domain/` vs PostGIS (`libs/`)** :
  - **`domain/` (calcul pur, zéro I/O)** exécute **exclusivement au démarrage**
    la vérification de non-chevauchement des zones météo (`SPEC-ARCH-05`,
    `SPEC-METEO-02` AC-3 : deux zones se chevauchent si l'intérieur de leurs
    emprises a une surface commune, inclusion comprise, **et** si leurs plages
    d'altitude `[min, max[` se recouvrent, `SPEC-METEO-02` cas 1) ainsi que le
    découpage en mémoire du graphe des sentiers par zone et altitude (`ADR-007`).
  - **PostGIS (`libs/`)** assure la persistance 3D (`EPSG:4326`) et les
    contrôles/requêtes spatiales d'import et de rattachement (position à La
    Réunion, distance point d'eau–tracé, rattachement `position précise` des
    spots aux zones). Aucun découpage des tracés figé à l'import n'est
    conservé : le découpage est toujours recalculé **au démarrage** (`ADR-007`,
    garantissant `SPEC-METEO-02` Scénario 2).
- **Point situé exactement sur la frontière 2D entre deux emprises** : une
  frontière partagée sans surface intérieure commune (aire d'intersection
  nulle) ne constitue pas un chevauchement (`SPEC-METEO-02` AC-3). Un point
  tombant exactement sur la frontière 2D de plusieurs zones compatibles en
  altitude est rattaché de façon déterministe (`REQ-107`) à **une seule** zone :
  le premier identifiant de zone par ordre lexicographique parmi les zones
  couvrant le point (`ST_Covers` avec `ORDER BY zone_id ASC LIMIT 1` côté
  PostGIS/`libs/` pour les spots, et règle identique bord inclus côté
  `domain/`/`ADR-007` pour les sentiers ; `SPEC-METEO-02` AC-1).
- **Frontière avec `ADR-008`** : la base stocke et retrouve ; elle ne décide pas.
  Le découpage des tronçons par zone au démarrage alimente le graphe (`ADR-007`),
  et le découpage par créneau horaire, qui dépend de l'allure (`SPEC-METEO-04`
  cas 6), reste dans les moteurs de calcul (`ADR-008`).

**Coordonnées**

- Stockage en WGS 84 (`EPSG:4326`, celui du GPX, `ADR-010`) ; longueurs et
  distances calculées en projection locale RGR92 / UTM 40S (`EPSG:2975`). Les
  altitudes sont celles fournies par le référentiel importé.

**Séries temporelles**

- Prévisions reçues et historique des pluies suivent le même modèle : une ligne
  par zone, créneau et type de donnée (unicité `(zone_id, creneau, type_donnee)`),
  avec sa date de mise à jour (`REQ-104`) ; une réception ultérieure du même
  créneau et type de donnée remplace la précédente. Conformément à `ADR-005`
  (point 4, sous réserve de confirmation client en revue `REQ-113`),
  l'historique des pluies s'alimente de la dernière prévision reçue pour chaque
  heure écoulée, avec **durée de rétention distincte** entre les prévisions
  courantes 3 jours (fenêtre glissante des 3 jours) et l'historique des pluies
  (`pluies.durée_conservation` paramétrée dans `ADR-003`, `SPEC-METEO-05` AC-6).
- La purge de l'historique des pluies est une tâche planifiée de l'application
  (suppression des créneaux plus anciens que la durée paramétrée), testée par
  `CASE-METEO-24`. Elle n'utilise pas d'extension de planification de la base.
- Les durées de conservation restent ouvertes (historique des pluies :
  `SPEC-METEO-05` ; données personnelles : `ZO-26`) : le schéma ne les code pas
  en dur, elles viennent du paramétrage.
- Un compteur quotidien d'appels API par source (`ADR-005`) est persisté en
  base afin de résister aux redémarrages de l'instance backend.

## Ce qui nous ferait revenir dessus

- Docker ne fonctionne pas sur le poste de démonstration (repli d'`ADR-001` sur
  deux processus locaux) et PostgreSQL avec PostGIS ne s'y installe pas de façon
  fiable → réévaluer l'option B (SQLite + SpatiaLite).
- Le découpage météo réel ou la durée de conservation des pluies font dépasser
  quelques millions de lignes d'historique → réévaluer une solution dédiée aux
  séries temporelles.
- La logique de calcul se met à dépendre de requêtes SQL spatiales au point de
  rendre les jeux de référence d'`ADR-008` non reproductibles sans base →
  recentrer la base sur le stockage.
