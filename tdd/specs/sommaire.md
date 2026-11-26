# Sommaire des spécifications — MeteoSport

Source CDC : `tdd/docs/cdc/cahier-des-charges-v1.md` (v1.3 — 24/11/2026).

Index des domaines. Un fichier `tdd/specs/<domaine>.md` par domaine.

| Domaine | Fichier | Code `<DOM>` | Statut |
|---|---|---|---|
| Architecture, application web orientée mobile et paramétrage | [`architecture.md`](./architecture.md) | `ARCH` | proposé |
| Comptes, profil et RGPD | [`comptes-profil.md`](./comptes-profil.md) | `AUTH` | proposé |
| Référentiels internes | [`referentiels.md`](./referentiels.md) | `REF` | proposé |
| Sources externes, météo et fraîcheur | [`sources-meteo.md`](./sources-meteo.md) | `METEO` | proposé |
| Trail : recherche, routage et trajet conseillé | [`trail.md`](./trail.md) | `TRAIL` | proposé |
| Moteurs de calcul et explications | [`calculs.md`](./calculs.md) | `CALC` | proposé |
| Export GPX | [`export-gpx.md`](./export-gpx.md) | `GPX` | proposé |
| Pêche | [`peche.md`](./peche.md) | `PECHE` | proposé |
| Comparateur d'activités | [`comparateur.md`](./comparateur.md) | `COMP` | proposé |
| Administration et alertes | [`administration.md`](./administration.md) | `ADMIN` | proposé |

Aucun domaine annoncé manquant dans `tdd/specs/`.

## Hors cartographie (retirés CDC)

- IDs retirés en v1.2 : `REQ-030`, `REQ-112`, `R-15`.
- Contrainte §7 n°1 retirée en v1.2 (délai de livraison suivi dans le planning projet, hors CDC).

## Description des domaines

### `ARCH` — Architecture, application web orientée mobile et paramétrage
- **Périmètre :** aucun budget de réalisation (contrainte 2) ; aucun coût récurrent ni source payante, aucun hébergement payant pour la démonstration en local (`REQ-102`, contrainte 2) ; exécution de bout en bout en local avant mise en ligne (`REQ-111`, contrainte 8) ; application web orientée mobile, installation sur l'écran d'accueil si le navigateur le permet, fonctionnement uniquement connecté (`REQ-101`, `REQ-109`, contraintes 5 et 6) ; sans connexion, message d'indisponibilité des informations et invitation à se reconnecter (`REQ-109`) ; territoire limité à La Réunion (contrainte 4 / CDC §7) ; externalisation des paramètres configurables : découpage météo paramétrable afin de respecter les quotas des sources (`REQ-108`, `REQ-102`), paliers VMA, valeurs par défaut, seuil d'équivalence, âge maximal de chaque type de donnée (`REQ-115`, `R-07`).
- **Couverture CDC :** `REQ-101`, `REQ-102` (partagé `METEO`), `REQ-108` (partagé `METEO`), `REQ-109`, `REQ-111`, `REQ-115` — fichier `architecture.md` rédigé — statut proposé ; contraintes 2, 3, 5, 6, 8 ; C4 partiel avec `REF`.
- **Ownership (norme = ce sommaire) :** `architecture.md` ne doit **pas** se déclarer propriétaire de `REQ-103`, `REQ-104`, `REQ-105`, `REQ-106`, `REQ-107`, `REQ-114` ni des `R-*` déjà propriétaires ailleurs (`METEO` / `AUTH` / `ADMIN` / `CALC` / `COMP` / …). Tout appui technique transverse = renvoi « mise en œuvre / ADR », pas ownership matrice. Les SPEC-ARCH d'intégrité structurelle / stack sont des choix d'équipe / ADR, distincts de l'ownership CDC.
- **Note terminologique :** le CDC n'emploie pas le terme « PWA » ; libellé aligné sur `REQ-101` / contrainte 5 (« application web orientée mobile », « installation sur l'écran d'accueil »). Le titre et le corps de `architecture.md` doivent reprendre ce libellé CDC ; remplacer « PWA » par ce libellé ou le cantonner à une note « terme technique équipe ≠ CDC ».
- **Question ouverte CDC :** `ZO-01` (fonction / décideur client) — hors spécification fonctionnelle ; suivi CDC §11, pas de SPEC attendue.

### `AUTH` — Comptes, profil et RGPD
- **Périmètre :** inscription (≥ 15 ans), connexion, déconnexion, réinitialisation du mot de passe (`REQ-015`), sécurité du compte (`REQ-114` : pas de mot de passe en clair ; blocage temporaire après échecs consécutifs), cloisonnement des données, gestion du profil facultatif (âge, poids, taille, VMA + bornes plausibles) et du classement des sports favoris, profil et classement des sports favoris synchronisés / retrouvés sur tous les appareils de l'utilisateur (`REQ-015`), recueil et retrait du consentement, conditions d'utilisation, politique de confidentialité, export standard et suppression du compte ; données de forme physique soumises au RGPD (contrainte 9 / CDC §7 ; `ZO-26`, `ZO-33`).
- **Hors CDC / extension équipe :** changement du mot de passe authentifié — `SPEC-AUTH-11` (décision équipe 25/11/2026), non exigé par `REQ-015` ; ne figure **pas** en Couverture CDC / matrice REQ (pas d'ID `REQ-*` inventé pour cette extension).
- **Couverture CDC :** `REQ-015` à `REQ-020`, `REQ-105`, `REQ-114` ; `R-13`, `R-14`, `R-16` ; `R-17` (partagé avec `CALC` — valeurs par défaut / profil) ; `REQ-115` (partiel — consommation des valeurs par défaut du profil / `R-17` ; paramétrage → `ARCH`). Note : `R-20` — calcul paliers VMA → `CALC` ; cotation officielle (`REQ-006`) et conso. niveau déduit des paliers (`REQ-010` / `SPEC-TRAIL-04`) → `TRAIL`.
- **Points ouverts à raccrocher :** durée de conservation (`ZO-26`), qualification RGPD des données de forme physique (`ZO-33`) — contrainte 9 / CDC §7.

### `REF` — Référentiels internes
- **Périmètre :** schémas de données et procédures d'import des sentiers officiels balisés (tracés, cotations officielles) et des spots de pêche (positions précises) — les deux référentiels de `REQ-032` —, territoire limité à La Réunion (contrainte 4 / CDC §7), modèle de données des points d'eau potable (support de `REQ-014` / `R-09` ; **hors** liste fermée des deux référentiels de `REQ-032` — modèle dans `REF`, affichage/avertissement dans `CALC`), ainsi que modélisation des critères de sécurité propres aux 3 parcours du panel pilote (La Possession → Mafate, Roche Écrite, Piton des Neiges).
- **Couverture CDC :** `REQ-023`, `REQ-032` ; `R-01`, `R-06` ; `REQ-014`, `R-09` (partiel — modèle points d'eau ; affichage → `CALC`).

### `METEO` — Sources externes, météo et fraîcheur
- **Périmètre :** catalogue documenté des sources gratuites retenues (producteur, fréquence, quotas, conditions d'utilisation), découpage géographique météo paramétrable, prévisions sur 3 jours (heure par heure et par jour), constitution de l'historique interne des pluies récentes, horodatage de fraîcheur et gestion des indisponibilités ou données périmées sans extrapolation.
- **Couverture CDC :** `REQ-007` (couverture pleine — affichage météo zone × heure de passage / `SPEC-METEO-04`), `REQ-031` (partiel — constitution + affichage zones d'itinéraire / `SPEC-METEO-03` ; capacité données spot aussi dans `SPEC-METEO-03` ; réalisation UI page spot consulté → `PECHE` / `SPEC-PECHE-03`), `REQ-102`, `REQ-103` (partiel — messages / fraîcheur génériques dont secteur zone & spot via `SPEC-METEO-06` ; affichage état sentiers / message secteur sentier → `TRAIL`), `REQ-104` (partiel — capacité horodatage ; affichage état sentiers → `TRAIL` ; UI spot/reco → `PECHE`), `REQ-108`, `REQ-113`, `REQ-115` (partiel — âge maximal / fraîcheur des données ; externalisation paramètre → `ARCH`) ; `R-03`, `R-07` (partiel — règle + messages génériques `SPEC-METEO-06` ; affichage secteur sentier → `TRAIL` ; param. âge → `ARCH`), `R-10`, `R-18`.
- **Renvoi entrant :** `REQ-032` (partiel) — rattachement météo aux éléments des référentiels : indirect, par la zone du découpage météo (hypothèse déclarée dans `SPEC-REF-06`, portée par `SPEC-METEO-02`) ; rattachement état des sentiers : modèle de lien / rattachement dans `REF`, forçage / saisie admin `ADMIN` (`R-08` / `REQ-021`), affichage `TRAIL` (`REQ-004`) ; source auto éventuelle hors inventaire tant que non choisie (CDC §1).

### `TRAIL` — Trail : recherche, routage et trajet conseillé
- **Périmètre :** saisie des critères du jour même (départ/arrivée, heure de départ, aller simple/aller-retour, dénivelé) et second mode par distance ou niveau ; construction d'itinéraire sur sentiers balisés ajustable par l'utilisateur, affichage de l'état des sentiers et de la cotation, gestion des impasses (contrainte bloquante + parcours proche réalisable) ; trajet conseillé sur panel pilote seulement, respectant les filtres (difficulté…), éventuellement dans un autre secteur ; hors panel, message d'indisponibilité (`REQ-008`).
- **Couverture CDC :** `REQ-001` à `REQ-004`, `REQ-006`, `REQ-008`, `REQ-010` (partiel avec `CALC`) ; `R-01`, `R-02`, `R-03` (conso. heure de passage — affichage météo → `METEO` / `SPEC-METEO-04`), `R-04`, `R-06`, `R-07` (partiel — affichage message d'indisponibilité / donnée périmée pour le secteur du sentier ; paramétrage âge → `METEO`/`ARCH`), `R-17` (partiel — VMA / allure absente → valeur par défaut (`R-17`) ; niveau déduit via paliers (`R-20`), `SPEC-TRAIL-04`), `R-18` (conso. — jour même / borne recherche ; prévisions 3 jours → `METEO`), `R-19` (conso. — départage trajet conseillé ; calcul verdict → `CALC`), `R-20` (cotation officielle / `REQ-006` ; conso. niveau déduit des paliers pour `REQ-010` / `SPEC-TRAIL-04` — calcul paliers → `CALC`) ; `REQ-026` / `R-11` (partiel — UI trajet choisi & conseillé avec `ADMIN`, `SPEC-TRAIL-05` ; **page sentier**, `SPEC-TRAIL-08` à créer) ; `REQ-103`, `REQ-104` (partiel avec `METEO` : affichage pour l'état des sentiers, `SPEC-TRAIL-05`, `SPEC-TRAIL-07`).
- **Renvois (hors couverture propriétaire) :**
  - `R-08` / `REQ-021` — propriétaire `ADMIN` ; `TRAIL` consomme l'état forcé à l'affichage (`SPEC-TRAIL-05`) ← `ADMIN` (`R-08`, `REQ-021`).
- **Points à raccrocher ailleurs :** la clause de `REQ-002` « en aller-retour, la météo de chaque passage est affichée séparément » et l'affichage météo à l'heure de passage (`REQ-007`) relèvent de `METEO` ; couverts par `SPEC-METEO-04` (AC-2) ; `TRAIL` fournit les deux passages distincts (`SPEC-TRAIL-01`, AC-5) sans porter l'UI météo. Les prévisions 3 jours des zones d'itinéraire (`REQ-031`) : constitution + affichage → `METEO` (`SPEC-METEO-03`) ; affichage spot → `PECHE` (`SPEC-PECHE-03`). L'affichage des alertes sur la page de chaque sentier / spot (`REQ-026`, `R-11`) : **garantie** portée par `ADMIN` (`SPEC-ADMIN-04`, `administration.md` rédigé) ; **réalisation UI** page sentier → `TRAIL` (`SPEC-TRAIL-08` à créer ; `ARB-009` **clos** le 25/11/2026 — option A) ; page / recommandation spot → `PECHE` (déjà dans `peche.md`). Les parcours du panel pilote et leurs critères de sécurité utilisés par le trajet conseillé sont à déclarer dans `REF` (`REQ-023`, `R-06`).

### `CALC` — Moteurs de calcul et explications
- **Périmètre :** règles déterministes reproductibles et sans IA : temps de parcours (trail et randonnée, VMA ou allure par défaut, dénivelé), quantités d'eau et de nourriture (incluant la chaleur), grille d'équipement, verdict à 3 niveaux (règles du sentier, grille générale, vigilances officielles, pluie récente), affichage indicatif des points d'eau, et explications en langage courant (IA gratuite ou textes types).
- **Couverture CDC :** `REQ-005`, `REQ-009`, `REQ-010` (niveau de l'utilisateur, partiel avec `TRAIL`), `REQ-012` à `REQ-014`, `REQ-029`, `REQ-107`, `REQ-115` (partiel — paliers VMA et valeurs par défaut utilisées par les calculs ; seuil d'équivalence → `COMP`/`ARCH` ; âge max des données → `METEO`/`ARCH`) ; `R-05`, `R-09`, `R-10` (conso. pluie récente pour `REQ-029` ; constitution historique → `METEO`), `R-17`, `R-19`, `R-20`.

### `GPX` — Export GPX
- **Périmètre :** validation du tracé retenu (trajet choisi ou trajet conseillé), génération d'un fichier `.gpx` conforme au format standard et vérifiable par import sur les appareils de test de l'équipe (`REQ-011`, `REQ-110`) ; en zone sans réseau, seul le fichier `.gpx` reste disponible (contrainte 6) — l'application elle-même ne fonctionne pas hors connexion (`REQ-109` → `ARCH`).
- **Couverture CDC :** `REQ-011`, `REQ-110`.

### `PECHE` — Pêche
- **Périmètre :** saisie du créneau sur place et du point de départ pour le jour même, évaluation des spots (vent, houle, marée, solunaire, pluie, clarté estimée via l'historique des pluies) sans distinction de technique, prise en compte de la distance, justification des critères et retrait signalé d'un critère sans source gratuite.
- **Couverture CDC :** `REQ-024`, `REQ-025`, `REQ-031` (partiel — affichage spot consulté / `SPEC-PECHE-03` ; constitution + affichage zones d'itinéraire → `METEO` / `SPEC-METEO-03`) ; `R-10` (conso. — clarté estimée / `REQ-024` ; constitution historique → `METEO`), `R-18` (conso. — jour même / borne recherche ; prévisions 3 jours → `METEO`) ; `REQ-026`, `R-11` (partiel avec `ADMIN` : réalisation UI des alertes sur recommandation de spots et page spot) ; `REQ-027` (affichage invitation réglementaire littoral ; création → `ADMIN`) ; `REQ-104` (partiel — affichage date de MAJ météo/marines ; capacité → `METEO`).

### `COMP` — Comparateur d'activités
- **Périmètre :** calcul et justification du score comparatif entre trail (sentiers pilotes proches du point de départ) et pêche pour le créneau du jour même, gestion du cas « aucune sortie recommandée » si les deux activités sont défavorables, et arbitrage par le classement des sports favoris sous le seuil d'équivalence.
- **Couverture CDC :** `REQ-028` ; `R-12`, `R-18` (conso. — jour même / borne recherche ; prévisions 3 jours → `METEO`) ; `REQ-115` (partiel — consommation du seuil d'équivalence ; paramétrage → `ARCH`) ; `R-19` (partiel — conso. verdict trail / vigilance ; calcul → `CALC`).
- **Renvoi :** `COMP` hors `REQ-026` / `R-11` **tant que** l'UI ne propose aucun sentier/spot nommé (`SPEC-COMP-01` : score / type d'activité sans point précis) ; les alertes s'affichent sur les parcours `TRAIL` / `PECHE` après choix d'activité. Si une `SPEC-COMP-*` affiche un sentier ou spot précis, appliquer `R-11` / renvoi UI alertes (`TRAIL`/`PECHE`/`ADMIN`).

### `ADMIN` — Administration et alertes
- **Périmètre :** contrôle d'accès réservé au rôle administrateur, forçage temporaire ou permanent de l'état d'un sentier (avec journalisation de l'auteur, de la date et du motif), création/modification/retrait d'alertes génériques (dont Réserve naturelle marine et risque requin) rattachées aux sentiers ou spots, et garantie d'affichage sur chaque **page sentier/spot** et toute **recommandation qui propose un sentier ou un spot** (`REQ-026`, `R-11`) ; le score `COMP` (`REQ-028`) sans point précis est hors cette facette (voir renvoi `COMP`).
- **Couverture CDC :** `REQ-021`, `REQ-022`, `REQ-023` (partiel — borne : espace admin limité aux statuts des sentiers et aux alertes ; critères panel → `REF`), `REQ-026`, `REQ-027`, `REQ-106` ; `R-08`, `R-11`.

## Hors périmètre (renvoi CDC §6)

Hors périmètre fonctionnel : voir **CDC §6** — ne pas extrapolater au-delà des exclusions et bornes qui y sont listées. Les specs domaine portent déjà les exclusions §6 qui les concernent.

## Matrice de traçabilité (index)

### REQ actives → domaine(s)

| ID | Propriétaire | Partiel / renvoi |
|---|---|---|
| `REQ-001`, `REQ-003`, `REQ-004`, `REQ-006`, `REQ-008` | `TRAIL` | — |
| `REQ-002` | `TRAIL` | partiel `METEO` — clause météo aller-retour (chaque passage affiché séparément) / `SPEC-METEO-04` ; `TRAIL` fournit les deux passages (`SPEC-TRAIL-01`) |
| `REQ-005`, `REQ-009`, `REQ-012`–`REQ-014`, `REQ-029`, `REQ-107` | `CALC` | `REQ-014` modèle points d'eau aussi `REF` |
| `REQ-007`, `REQ-031`, `REQ-103`, `REQ-104`, `REQ-113` | `METEO` | `REQ-007` couverture pleine `SPEC-METEO-04` (affichage météo zone × heure ; passages distincts fournis par `TRAIL` / `SPEC-TRAIL-01`) ; `REQ-031` constitution + affichage zones d'itinéraire / `SPEC-METEO-03` ; capacité données spot aussi dans `SPEC-METEO-03` ; réalisation UI page spot → `PECHE` (`SPEC-PECHE-03`) ; `REQ-103` (partiel — messages / fraîcheur génériques dont secteur zone & spot via `SPEC-METEO-06` ; affichage état sentiers / message secteur sentier → `TRAIL`) ; `REQ-104` affichage état sentiers → `TRAIL` (partiel) ; `REQ-104` UI spot/reco → `PECHE` (partiel) |
| `REQ-010` | `TRAIL` + `CALC` | partagé |
| `REQ-011`, `REQ-110` | `GPX` | — |
| `REQ-015`–`REQ-020`, `REQ-105`, `REQ-114` | `AUTH` | — |
| `REQ-021`, `REQ-022`, `REQ-026`, `REQ-027`, `REQ-106` | `ADMIN` | `REQ-026` UI trajet → `TRAIL` (`SPEC-TRAIL-05`) ; UI page sentier → `TRAIL` (`SPEC-TRAIL-08` à créer ; `ARB-009` clos) ; UI spot/reco → `PECHE` ; `REQ-027` affichage invitation réglementaire littoral → `PECHE` (création / rattachement → `ADMIN`) |
| `REQ-023`, `REQ-032` | `REF` | `REQ-023` partiel `ADMIN` (borne : admin limité aux statuts et alertes) ; `REQ-032` rattachement météo → `METEO` (partiel) ; rattachement état des sentiers → modèle / lien `REF`, forçage `ADMIN` (`R-08` / `REQ-021`), affichage `TRAIL` (`REQ-004`) |
| `REQ-024`, `REQ-025` | `PECHE` | — |
| `REQ-028` | `COMP` | — |
| `REQ-101`, `REQ-109`, `REQ-111` | `ARCH` | — |
| `REQ-102`, `REQ-108` | `ARCH` + `METEO` | partagé |
| `REQ-115` | `ARCH` | partiel `AUTH` (conso. valeurs par défaut / `R-17`), `CALC` (paliers/défauts calculs), `COMP` (seuil), `METEO` (âge max) ; paramétrage → `ARCH` |

### R actives → domaine(s)

| ID | Propriétaire | Partiel / renvoi |
|---|---|---|
| `R-01` | `REF` / `TRAIL` | données référentiel → `REF` ; application aux trajets choisi/conseillé → `TRAIL` |
| `R-06` | `REF` / `TRAIL` | consignation critères panel → `REF` ; déclenchement trajet conseillé → `TRAIL` |
| `R-02`, `R-04` | `TRAIL` | — |
| `R-03` | `METEO` | conso. heure de passage → `TRAIL` |
| `R-05`, `R-09`, `R-19`, `R-20` | `CALC` | `R-09` modèle → `REF` ; `R-19` conso. `COMP` (défavorable / vigilance), `TRAIL` (départage trajet conseillé) ; `R-20` cotation → `TRAIL` (`REQ-006`) ; conso. niveau / suggestion (`REQ-010`, `SPEC-TRAIL-04`) → `TRAIL` ; calcul paliers → `CALC` |
| `R-07` | `METEO` | règle + messages génériques `SPEC-METEO-06` (dont secteur zone & spot) ; affichage message d'indisponibilité / donnée périmée secteur sentier → `TRAIL` (partiel) ; paramétrage âge → `METEO`/`ARCH` |
| `R-08` | `ADMIN` | conso. état forcé affichage → `TRAIL` |
| `R-10` | `METEO` | conso. `PECHE` (clarté / `REQ-024`), `CALC` (pluie récente / `REQ-029`) |
| `R-11` | `ADMIN` | UI trajet → `TRAIL` (`SPEC-TRAIL-05`) ; UI page sentier → `TRAIL` (`SPEC-TRAIL-08` à créer ; `ARB-009` clos) ; UI spot/reco → `PECHE` |
| `R-12` | `COMP` | — |
| `R-13`, `R-14`, `R-16` | `AUTH` | `R-16` prérequis transverse |
| `R-17` | `AUTH` / `CALC` | partiel `TRAIL` (VMA / allure absente → valeur par défaut ; niveau déduit via paliers `R-20`) |
| `R-18` | `METEO` | conso. `TRAIL`, `PECHE`, `COMP` |

### ZO → statut

| ID | Domaine / suivi | Statut |
|---|---|---|
| `ZO-01` | Transverse / CDC §11 | Hors SPEC fonctionnelle — pas de SPEC attendue |
| `ZO-26` | `AUTH` | Point ouvert à raccrocher |
| `ZO-33` | `AUTH` | Point ouvert à raccrocher |

### Contraintes CDC §7 → domaine

| Contrainte | Domaine(s) |
|---|---|
| C1 | Hors cartographie — retirée v1.2 |
| C2, C3 | `ARCH` + `METEO` |
| C8 | `ARCH` |
| C4 | `REF` / `ARCH` |
| C5 | `ARCH` |
| C6 | `ARCH` + `GPX` (seul `.gpx` hors réseau) |
| C7 | `METEO` |
| C9 | `AUTH` |
| C10 | `ADMIN` (+ affichage invitation → `PECHE`) |

## Chaîne

```text
REQ-nnn → SPEC-<DOM>-nn → CASE-<DOM>-nn
```

Voir aussi (à créer) : `tdd/docs/traceability.md`, `tdd/tests/cases/<domaine>/sommaire.md`.
