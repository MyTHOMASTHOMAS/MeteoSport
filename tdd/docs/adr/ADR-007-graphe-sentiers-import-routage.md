# ADR-007 — Import des référentiels, graphe des sentiers et moteur de routage

**Statut :** proposé
**Date :** 25/11/2026
**Décidé par :** équipe projet

---

## Contexte

Les sentiers officiels balisés (et, par hypothèse d'équipe, les points d'eau
potable, `REQ-014`) et les spots de pêche forment des référentiels internes,
chargés par import (`REQ-032`). Seuls ces sentiers peuvent être proposés : le
trajet choisi comme le trajet conseillé n'empruntent que des sentiers du
référentiel (`R-01`).

Ce que les specs demandent au référentiel et au routage :

- **Import** (`SPEC-REF-04`, `SPEC-REF-02`, `SPEC-REF-03`, `SPEC-REF-05`) — lancé
  par l'équipe projet ; contrôle élément par élément (champs obligatoires dont
  `cotation officielle`, position à La Réunion selon `Contrainte 4`, tracé avec
  altitudes complètes, points d'eau proches du tracé avec date de source si
  source externe selon `REQ-104` / `R-07`, critères de sécurité réservés au
  panel pilote selon `R-06` / `R-19`, zone météo existante si renseignée,
  cohérence du panel pilote, identifiants et alias uniques) ; refus motivé
  sans bloquer les éléments valides ; fichier illisible ou vide refusé en
  entier ; mise à jour sans doublon en conservant forçages (`R-08`) et alertes
  (`R-11`) ; aucun retrait en V1 ; compte rendu. Le format est laissé à
  l'équipe.
- **Sentiers** (`SPEC-REF-01`, `SPEC-REF-03`, `SPEC-REF-05`) — tracé avec
  altitudes, longueur, dénivelés, cotation officielle, appartenance au panel
  pilote ; enchaînement de deux sentiers **seulement par un point de jonction
  commun** (AC-3, hypothèse de modélisation).
- **Trajet choisi** (`SPEC-TRAIL-01`, `SPEC-TRAIL-02`, `REQ-001`, `REQ-002`,
  `REQ-003`) — aller simple ou aller-retour, le plus court en distance parmi les
  itinéraires qui respectent le dénivelé accepté et la difficulté maximale ;
  l'état des sentiers (`REQ-004`, `R-02`) n'entre pas dans la construction ;
  ajustement par l'utilisateur, refusé s'il sort du référentiel ou rend le
  trajet discontinu.
- **Aucun itinéraire valide** (`SPEC-TRAIL-03`) — nommer chaque contrainte
  bloquante (départ et arrivée non reliés, dénivelé, difficulté, point hors
  référentiel, plage de distance ou de durée) et proposer un parcours proche :
  même départ, arrivée relâchée, puis dénivelé le plus proche.
- **Suggestion par distance ou par niveau** (`SPEC-TRAIL-04`, `REQ-010`) — depuis
  un point de départ, trace dont la longueur est la plus proche du milieu de la
  plage saisie, ou dont la durée estimée est la plus proche du milieu de la plage
  cible du niveau souhaité (pré-rempli depuis la VMA ou par défaut et
  modifiable), en respectant les filtres facultatifs (dénivelé accepté,
  difficulté maximale).
- **Trajet conseillé** (`SPEC-TRAIL-07`, `REQ-008`, `R-04`, `R-05`, `R-06`,
  `R-19`, `REQ-107`) — uniquement sur le panel pilote (les 3 parcours uniques
  de `REQ-023`, sans variantes déclarées), sentiers disponibles à leur heure
  estimée de passage (`R-02`), aller et retour (`REQ-002`), sans autre horaire
  (`R-04`) ; départage déterministe sans IA (`R-05`, `REQ-107`, AC-12) par
  meilleur verdict (`R-19`, AC-14), conservation du départ et de l'arrivée,
  absence d'alerte (`R-11`), puis proximité du départ.
- **Météo par tronçon** (`R-03`, `SPEC-METEO-02` cas limite 5, `SPEC-METEO-04`)
  — un tronçon qui traverse plusieurs zones est découpé en autant de tronçons ;
  chaque tronçon reçoit la météo de sa zone à son heure estimée de passage, et
  deux météos en aller-retour (`REQ-002`).

Contraintes transverses : monorepo à 3 workspaces et Double DAG (`ADR-001`,
`SPEC-ARCH-01` à `04`, `08`, `09`) — calculs purs dans `server/src/domain/`
(zéro I/O, `SPEC-ARCH-02`), I/O fichiers et PostGIS dans `server/src/libs/`,
schémas `Zod` dans `server/src/config/` / `shared/src/schemas/`, orchestration
dans `server/src/services/`, unique Composition Root HTTP `server/src/index.ts` ;
découpage météo en GeoJSON lu au démarrage (`ADR-003`) ; résultats déterministes
et reproductibles (`REQ-107`, `R-05`) ; exécution locale démontrable (`REQ-111`)
et coût nul (`REQ-102`) ; fin de cycle le 09/12/2026. Le graphe du panel pilote
et des sentiers chargés au-delà compte de quelques dizaines à quelques
centaines de sentiers. Ces choix restent réversibles vis-à-vis des arbitrages
specs ouverts (`ARB-REF-05`, `ARB-TRAIL-01`, `ARB-TRAIL-02`).

## Options envisagées

### Format d'import

#### Option F1 — GeoJSON

| | |
|---|---|
| Ce qu'elle apporte | Format ouvert standard, éditable et vérifiable visuellement dans des outils SIG libres ; géométries 3D natives (altitude en 3ᵉ coordonnée) ; même format que le découpage météo (`ADR-003`). |
| Ce qu'elle coûte | Les données sans géométrie (composition des parcours pilotes) tiennent dans des entités sans géométrie, moins naturelles à éditer. |
| Ce qu'elle rend difficile plus tard | Rien de notable : la plupart des sources se convertissent en GeoJSON. |

#### Option F2 — GPX pour les tracés, CSV pour les attributs

| | |
|---|---|
| Ce qu'elle apporte | Format des tracés de randonnée publiés ; CSV éditable en tableur. |
| Ce qu'elle coûte | Plusieurs fichiers à garder cohérents par identifiant ; jonctions et points d'eau mal représentés ; deux analyseurs à écrire. |
| Ce qu'elle rend difficile plus tard | Ajouter un attribut structuré (liste de critères, alias multiples). |

#### Option F3 — JSON propre au projet

| | |
|---|---|
| Ce qu'elle apporte | Structure libre, validée par schéma. |
| Ce qu'elle coûte | Aucun outil pour éditer ou visualiser les tracés. |
| Ce qu'elle rend difficile plus tard | Échanger les données avec une source ou un outil externe. |

### Moteur de routage

#### Option R1 — Graphe en mémoire et algorithmes en TypeScript dans le backend

| | |
|---|---|
| Ce qu'elle apporte | Routage exclusivement sur le référentiel (`R-01`) ; contraintes propres au projet (dénivelé cumulé, difficulté maximale, énumération par distance) codées directement ; calcul déterministe et testable unitairement (`REQ-107`) ; aucun service supplémentaire. |
| Ce qu'elle coûte | Algorithmes à écrire et à tester par l'équipe ; graphe à reconstruire au démarrage. |
| Ce qu'elle rend difficile plus tard | Passer à l'échelle d'un très grand réseau (île entière à grain fin) sans optimisation. |

#### Option R2 — pgRouting dans une base PostgreSQL / PostGIS

| | |
|---|---|
| Ce qu'elle apporte | Algorithmes de plus court chemin éprouvés, exécutés dans la base. |
| Ce qu'elle coûte | Impose PostgreSQL / PostGIS à `ADR-002` ; la contrainte de dénivelé cumulé et l'énumération bornée par distance ne sont pas fournies et resteraient à écrire en SQL ; tests plus lourds (base nécessaire). |
| Ce qu'elle rend difficile plus tard | Changer de base de données. |

#### Option R3 — Moteur de routage externe (OSRM, GraphHopper)

| | |
|---|---|
| Ce qu'elle apporte | Moteur performant et maintenu. |
| Ce qu'elle coûte | Conteneur supplémentaire ; conçu pour router sur OpenStreetMap, il faudrait lui fournir un réseau limité au référentiel pour respecter `R-01` ; contraintes de dénivelé cumulé et de difficulté maximale hors de son modèle. |
| Ce qu'elle rend difficile plus tard | Faire évoluer les règles de construction, enfermées dans la configuration du moteur. |

## Décision

Nous retenons le **GeoJSON** pour l'import (option F1), avec des **jonctions
déclarées** dans les fichiers, et un **graphe en mémoire avec des algorithmes
écrits en TypeScript** dans `server/src/domain/` (option R1) ; le découpage des
sentiers en tronçons par zone météo est **précalculé au démarrage**.

### Import

1. **Fichiers.** GeoJSON en WGS 84 (longitude, latitude, altitude en mètres),
   un fichier par nature d'élément :
   - `sentiers` — `LineString` à 3 coordonnées : identifiant, nom, cotation
     officielle, appartenance au panel pilote *(choix technique d'équipe de
     double marquage si utilisé, `SPEC-REF-04` cas limite 14)*, identifiants des
     jonctions par lesquelles il passe, alias de sources, critères de sécurité
     *(sentiers pilotes seulement : statut de validation à la recette selon
     `SPEC-REF-05` AC-6, zone météo facultative — dédiée par hypothèse d'équipe
     ou déduite du tronçon selon `R-03`)* ;
   - `jonctions` — `Point` : identifiant ;
   - `points-eau` — `Point` : identifiant, nom facultatif, un ou plusieurs
     sentiers de rattachement (`SPEC-REF-03` AC-1), date de mise à jour de
     source si source externe (`SPEC-REF-04` AC-11, `REQ-104`, `R-07`) ;
   - `parcours-pilotes` — entités sans géométrie : identifiant, nom, liste
     ordonnée des sentiers ;
   - `spots` — `Point` : identifiant, nom, commune facultative, `secteur de
     pluie` facultatif (`R-10`, `SPEC-REF-02` ; les prévisions et vigilances
     utilisent la `position précise` selon `SPEC-METEO-02`), alias de sources.
2. **Contrôles.** Schémas de validation Zod à partir d'`unknown`
   (`server/src/config/` ou `shared/src/schemas/`, `ADR-001`, `ADR-012` point
   3), puis contrôles de cohérence purs (`server/src/domain/`) et spatiaux
   (`server/src/libs/` PostGIS) de `SPEC-REF-04` : présence des champs obligatoires par type dont `cotation
   officielle` (`SPEC-REF-04` AC-3, cas limite 1), altitude présente sur chaque
   sommet (cas limite 9), position dans le polygone de référence de La Réunion
   (contour libre figé dans le dépôt, `ADR-002`, `ADR-005` ; `Contrainte 4`,
   cas limite 2), jonction située sur le tracé de chaque sentier qui la cite
   (à une tolérance près, paramètre `ADR-003`), point d'eau rattaché à au moins
   un sentier et à moins de la distance maximale du tracé (`SPEC-REF-03` AC-1,
   cas limite 8), zone météo existante dans le découpage *lorsqu'elle est
   renseignée* sur un spot ou un critère (`ADR-003`, cas limite 10, AC-8),
   sentiers des parcours pilotes existants (cas limite 11), critères de sécurité
   refusés sur un sentier hors panel pilote (cas limite 15, AC-10), cohérence
   panel pilote / parcours, unicité des identifiants et des alias (refus des
   deux occurrences en cas de doublon, cas limites 4 et 12, AC-9). Longueur et
   dénivelés sont **calculés** à partir du tracé, jamais lus dans le fichier.
3. **Exécution.** Script CLI dédié hors processus HTTP (ex.
   `server/src/scripts/`, isolé et sans effet de bord à l'importation selon
   `SPEC-ARCH-09`, préservant `server/src/index.ts` comme unique Composition
   Root du serveur HTTP) lancé par l'équipe projet ; la lecture fichiers et les
   écritures PostGIS passent par `server/src/libs/` et l'orchestration
   transactionnelle par `server/src/services/`. Fichier illisible ou vide
   (`SPEC-REF-04` cas limite 7) : rien n'est écrit. Sinon, les éléments valides
   sont écrits en une transaction ; les forçages (`R-08`) et alertes (`R-11`)
   rattachés sont conservés. Le compte rendu (ajoutés, mis à jour, refusés avec
   motif, absents du fichier) est affiché et écrit dans un fichier.
4. **Prise en compte.** Au démarrage du serveur (`server/src/index.ts` →
   `server/src/services/` + `server/src/domain/`), le backend reconstruit
   graphe, longueurs/dénivelés et découpage zonal en mémoire ; un import est
   suivi d'un redémarrage du backend, comme une modification du découpage météo
   (`ADR-003`).

### Graphe

5. **Nœuds** : les jonctions déclarées et les extrémités de chaque sentier.
   **Arêtes** : les portions d'un sentier entre deux nœuds consécutifs le long de
   son tracé ; chaque arête garde l'identifiant de son sentier, sa géométrie 3D,
   sa longueur, son dénivelé positif et négatif dans chaque sens, et la
   cotation du sentier. Deux sentiers qui se croisent sans jonction déclarée ne
   communiquent pas (`SPEC-REF-01` AC-3).
6. **Points saisis.** Un départ ou une arrivée est projeté sur l'arête la plus
   proche ; au-delà d'une distance maximale paramétrée (`ADR-003`), la contrainte
   « départ hors référentiel » ou « arrivée hors référentiel » est renvoyée
   (`SPEC-TRAIL-03`, cas limite 3, AC-5).

### Algorithmes (`server/src/domain/`, zéro I/O)

7. **Trajet choisi** (`SPEC-TRAIL-01`, `SPEC-TRAIL-02`). Les arêtes dont la
   cotation dépasse la difficulté maximale sont écartées ; puis une recherche du
   plus court chemin sous contrainte de dénivelé (étiquettes non dominées
   distance / dénivelé cumulé) donne le plus court itinéraire qui respecte le
   dénivelé accepté. En **aller-retour** par tracé inversé (`SPEC-TRAIL-01`),
   la distance totale vaut `2 × d_aller` et le dénivelé positif cumulé sur toute
   la sortie vaut `D+(aller) + D-(aller) <= D+_accepté` (sans contrainte séparée
   sur `D−`). Les égalités sont départagées par un ordre stable des
   identifiants (`REQ-107`).
8. **Contrainte bloquante et parcours proche** (`SPEC-TRAIL-03`). En cas
   d'échec, le diagnostic multi-contraintes procède par étapes ordonnées :
   (a) recherche de **connexité seule** (sans filtre de difficulté ni de
   dénivelé) pour détecter si départ et arrivée ne sont pas reliés ;
   (b) recherche sous **contrainte de difficulté seule** (sans plafond de
   dénivelé) : si aucun chemin n'existe, la difficulté maximale est bloquante ;
   sinon, le plus faible dénivelé cumulé obtenu fournit le **`dénivelé minimal
   nécessaire`** (`AC-1`) ; (c) recherche sous **contrainte de dénivelé seule**
   pour isoler simultanément une contrainte bloquante de difficulté et de
   dénivelé (`cas limite 1`, `AC-4`). Le **parcours proche** cherche sur le
   graphe filtré par les contraintes actives (dénivelé accepté et difficulté
   maximale), en classant par **dénivelé le plus proche sous la limite acceptée**
   puis par proximité à l'arrivée (`SPEC-TRAIL-03`).
9. **Suggestion par distance ou par niveau** (`SPEC-TRAIL-04`). Énumération en
   profondeur des chemins simples depuis le départ (avec évaluation aller-retour
   identique au point 7 si demandé), élaguée dès que les filtres actifs
   (dénivelé accepté ou difficulté maximale, facultatifs selon `AC-5`) ou la
   borne supérieure sont dépassés :
   - **mode distance** : élagage à `longueur > distance_max` ; sélection du
     chemin le plus proche du milieu de la plage ;
   - **mode niveau** : aucune borne de longueur ; calcul de durée par le moteur
     (`ADR-008`) et élagage à `durée > durée_max` ; sélection du chemin le plus
     proche du milieu de la plage cible.
   Si aucun chemin ne tombe dans `[min, max]`, une passe de repli sans élagage
   supérieur retient la trace valide la plus proche au-dessus de `max`
   (`SPEC-TRAIL-04` `AC-4`, `SPEC-TRAIL-03` cas limite 5). L'exploration reste
   plafonnée par un nombre maximal de chemins explorés (paramètre `ADR-003`).
10. **Trajet conseillé** (`SPEC-TRAIL-07`). Pas de recherche libre : les
    candidats sont uniquement les 3 parcours pilotes uniques de l'import (sans
    variantes déclarées). Chacun est évalué (heures de passage, état et règles de
    chaque sentier à son heure, aller et retour, verdict) puis filtré et classé
    de façon déterministe sans IA (`R-05`, `REQ-107`, AC-12) selon
    `SPEC-TRAIL-07` (meilleur verdict `R-19`, conservation du départ et de
    l'arrivée, absence d'alerte `R-11`, proximité du départ).
11. **Ajustement** (`SPEC-TRAIL-02`). Le remplacement d'un sentier est accepté
    seulement si le trajet résultant reste une suite d'arêtes du graphe reliées
    par des nœuds communs entre le départ et l'arrivée (`cas limite 5`), sans
    bloquer un éventuel dépassement du dénivelé accepté ou de la difficulté
    maximale (signalé par avertissement non bloquant selon `SPEC-TRAIL-02`
    AC-6).

### Découpage par zone météo

12. Au démarrage, après chargement du graphe et du découpage météo,
    `server/src/domain/` découpe chaque arête en tronçons par zone en mémoire :
    intersection avec les emprises (frontière 2D incluse avec départage
    déterministe au premier `zone_id` par ordre lexicographique selon `ADR-002`
    et `SPEC-METEO-02` AC-1), puis coupure aux limites d'altitude selon
    l'intervalle semi-ouvert `[min, max[` (`SPEC-METEO-02` cas limite 1), le
    point de coupure étant interpolé entre deux sommets du tracé. Chaque tronçon
    porte sa zone (ou l'absence de zone, `SPEC-METEO-02` cas limite 2), sa
    position le long de l'arête et ses dénivelés. Ce découpage reste en mémoire
    jusqu'au prochain démarrage (PostGIS dans `server/src/libs/` conserve la
    persistance 3D `EPSG:4326` et les requêtes spatiales d'import/spots,
    `ADR-002`).
13. À chaque recherche, le moteur de calcul (`ADR-008`) attribue une plage
    entrée–sortie (`SPEC-CALC-01`) à chaque tronçon du trajet, aller et retour
    séparément, et réalise le sous-découpage dynamique par créneau horaire
    lorsqu'un tronçon traverse une même zone sur plusieurs créneaux
    (`SPEC-METEO-04` cas limite 6, AC-5).

## Raisons

- **`R-01` impose de router sur le référentiel et rien d'autre.** Un moteur
  externe (R3) route sur OpenStreetMap ; le restreindre au référentiel revient à
  lui fournir notre propre graphe, sans profiter de ses atouts.
- **Les contraintes sont propres au projet.** Plus court chemin sous plafond de
  dénivelé cumulé, énumération par plage de distance, candidats déclarés du
  trajet conseillé : aucun moteur ni pgRouting ne les fournit ; il faudrait les
  écrire de toute façon. Les écrire en TypeScript les garde testables sans base
  (`REQ-107`, `R-05`) et laisse `ADR-002` libre de son choix de base.
- **La taille du graphe le permet.** Quelques centaines d'arêtes : une recherche
  par étiquettes et une énumération plafonnée restent instantanées.
- **Jonctions déclarées.** Elles appliquent l'hypothèse de `SPEC-REF-01` sans
  créer de fausse connexion entre deux sentiers qui se croisent sans communiquer
  (pont, ravine) ; elles sont contrôlées à l'import.
- **GeoJSON.** Les tracés 3D, les jonctions, les points d'eau et les spots sont
  des géométries ; un format SIG ouvert permet de les vérifier visuellement et
  partage l'outillage du découpage météo.
- **Découpage précalculé.** Zones et référentiel ne changent qu'au redémarrage
  (`ADR-003` point 7 ; point 4 d'`ADR-007`) : un calcul unique évite de refaire
  les intersections à chaque recherche.

## Conséquences acceptées

- **Algorithmes à écrire et à tester** par l'équipe : plus court chemin sous
  contrainte, diagnostic des contraintes bloquantes, énumération bornée,
  projection d'un point, découpage par zone. Chacun reçoit des jeux de référence
  (`REQ-107`, `R-05`).
- **Plafond d'exploration.** La suggestion par distance peut ne pas examiner
  tous les chemins sur un grand réseau ; le plafond est un paramètre, et un
  plafond atteint est journalisé.
- **Redémarrage après chaque import.** Simple à opérer pour l'équipe, qui lance
  seule les imports (`SPEC-REF-04`).
- **Saisie des jonctions.** Chaque jonction doit être déclarée et citée par les
  sentiers qui y passent ; un oubli rend deux sentiers non enchaînables, ce qui
  se voit au compte rendu et aux tests du panel pilote.
- **Paramètres techniques de routage (`ADR-003` / `SPEC-ARCH-05`)** : distance
  maximale d'un point saisi au référentiel, tolérance de position d'une jonction
  sur un tracé, nombre maximal de chemins explorés — classés en configuration
  statique / variables d'environnement validées par `Zod` au démarrage (hors
  UI administrateur client).
- **Source des tracés et altitudes non tranchée ici** : elle relève du catalogue
  des sources (`REQ-113`). L'import exige seulement des tracés complets en
  altitude.
- **Dépendances** : stack, monorepo et validation Zod (`ADR-001`) ; stockage des
  géométries (`ADR-002`) ; paramètres (`ADR-003`) ; catalogue des sources et
  données météo (`ADR-005`) ; affichage cartographique des géométries
  (`ADR-006`) ; durée, heures de passage et verdict par les moteurs de calcul
  (`ADR-008`) ; tracé exporté (`ADR-010`) ; tests unitaires, d'import et jeux
  de référence (`ADR-011`) ; typage strict et validation Zod (`ADR-012`).

## Ce qui nous ferait revenir dessus

- Le référentiel chargé dépasse quelques milliers d'arêtes et les recherches
  deviennent perceptiblement lentes : on reconsidère pgRouting (R2) ou une
  optimisation de l'énumération.
- Le plafond d'exploration fait régulièrement manquer une trace pourtant
  présente dans la plage de distance : on change d'algorithme de suggestion.
- La saisie manuelle des jonctions devient la principale source d'erreurs
  d'import : on ajoute une détection automatique, soumise à confirmation.
- Le client demande de modifier les référentiels depuis l'espace
  d'administration : le rechargement à chaud du graphe devient nécessaire.
