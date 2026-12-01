# CASE-COMP-01 — Score comparatif trail / pêche du jour même : candidats proches, hors Réunion, sources indisponibles, ensemble vide et accès (REQ-028, R-18, R-07, REQ-104)

**Spécification :** `SPEC-COMP-01`
**Critère d'acceptation :** `AC-1`, `AC-2`, `AC-3`, `AC-4`, `AC-5`, `AC-6`, `AC-7`, `AC-8`, `AC-9`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-003`, `ADR-004`, `ADR-005`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin que « Que voulez-vous faire aujourd'hui ? » (`POST /api/comparateur`) dise honnêtement quelle activité est la plus propice, ce cas vérifie : (1) l'accès refusé aux anonymes (`R-16`, `AC-7`) ; (2) un score comparatif justifié trail / pêche pour le jour même, avec un temps disponible compté sur place et calé par défaut à l'heure courante (`REQ-028`, `R-18`, cas limite 2, `AC-1`, `AC-3`) ; (3) l'évaluation des seuls candidats proches : sentiers du panel pilote et spots du référentiel à La Réunion, sans sentier ni spot nommé dans la réponse (`AC-2`, `AC-8`) ; (4) le rejet d'un point de départ hors de La Réunion (`AC-4`) ; (5) le retrait signalé d'un critère pêche sans source gratuite (`AC-9`) ; (6) le signalement par zone météo d'une source indisponible ou périmée, avec calcul partiel ou activité « non évaluable », sans valeur inventée (`AC-5`) ; (7) les dates de mise à jour des informations externes, si la justification en affiche (`AC-6`) ; et (8) l'absence de comparaison unilatérale quand aucun sentier pilote n'est proche ou qu'aucun spot n'est disponible (cas limite 6). Si l'une de ces règles saute, le comparateur recommande une activité sur des données inventées, hors périmètre ou à un utilisateur non connecté.

## Cas

```gherkin
Étant donné l'application Express démarrée sur "db-test" avec Horloge.maintenant() fixée au 2026-06-15T09:00:00+04:00 (TZ=UTC), des sources simulées et la table comparateur de test injectée
Et quatre sentiers T1, T2 (panel pilote, à 6 et 12 km), T3 (panel pilote, à 40 km) et T_NP (hors panel pilote, à 5 km) du point de départ Saint-Paul
Et quatre spots SP1, SP2 (à 5 et 10 km), SP3 (à 45 km) et SP_HORS (Maurice), plus SP4 à 4 km de Saint-Philippe
Quand un utilisateur non authentifié appelle POST /api/comparateur (AC-7, cas limite 9)
Alors il reçoit HTTP 401 avec "{ message }" et aucune comparaison
Quand un utilisateur authentifié saisit le point de départ Saint-Paul et un temps disponible de 120 min sans heure de début, puis avec une heure de début 15:00
Alors la comparaison porte sur le 2026-06-15 et le créneau évalué est [09:00 ; 11:00[, puis [15:00 ; 17:00[, trajet non déduit (AC-1, R-18, cas limite 2)
Et seuls T1, T2, SP1 et SP2 sont évalués : T3, T_NP, SP3 et SP_HORS sont écartés (AC-2, AC-8)
Et le score trail vaut 100, le score pêche 75, l'activité la plus propice est le trail, avec une justification qui ne nomme aucun sentier ni spot (AC-1, AC-3, cas limite 3)
Et la justification n'est pas vide : elle donne les critères qui expliquent chaque score (AC-1)
Et si la justification affiche une information externe, celle-ci porte sa date de mise à jour (AC-6, conditionnel)
Quand le point de départ saisi est Port-Louis (Maurice) (AC-4, cas limite 4)
Alors il reçoit HTTP 400 avec un message explicite hors périmètre, sans comparaison ni recommandation
Quand le critère « houle » est déclaré sans source gratuite dans le catalogue (AC-9, cas limite 7)
Alors la houle est retirée du calcul côté pêche et ce retrait est signalé
Quand la source des données marines est indisponible (dernière donnée du 2026-06-14T20:00+04:00), puis quand toutes les sources de la pêche le sont (AC-5, cas limite 5)
Alors le calcul pêche est partiel sur les critères disponibles avec un message nommant la zone météo OUEST-COTIER et la dernière date connue, puis la pêche est « non évaluable », sans aucune valeur inventée
Quand le point de départ saisi est Saint-Philippe, où aucun sentier du panel pilote n'est dans le rayon, puis quand le référentiel des spots est vidé et le départ remis à Saint-Paul (cas limite 6)
Alors un message explicite d'absence de données comparables est affiché, sans score, sans comparaison unilatérale et sans sentier ni spot fictif (AC-8)
```

## Données

*Formule du score, rayon « proches » et seuil « pêche défavorable » non définis par la spec : valeurs injectées pour le test (table comparateur et paramètres `ADR-003` de test), en attente de recette / `ADR-008`. Noms de champs indicatifs, à aligner sur `SHD-SCH-010`.*

| Élément | Valeur |
|---|---|
| Horloge (`Horloge.maintenant()`, `TZ=UTC`) | `2026-06-15T09:00:00+04:00` (`Indian/Reunion`) |
| Points de départ | Saint-Paul `(-21.0097, 55.2706)` ; Saint-Philippe `(-21.3586, 55.7679)` ; Port-Louis, Maurice `(-20.1609, 57.5012)` |
| Temps disponible | A : `dureeMinutes = 120`, `heureDebut = null` ; B : `dureeMinutes = 120`, `heureDebut = "15:00"` (trajet estimé `35 min`) |
| Rayon « proches » (paramètre de test) | `15 km` |
| Table comparateur de test | score d'un candidat = `100 − 25 × (nombre de critères défavorables évalués)` (critères non évaluables exclus = calcul partiel) ; sentier « à risque » = `0` ; score d'une activité = meilleur score parmi ses candidats proches ; pêche défavorable si score `< 40` |
| Seuil d'équivalence `R-12` (paramètre de test) | `10` points (non atteint dans ce cas) |
| Sentiers (`db-test`, zone météo `HAUTS-OUEST`) | `T1` pilote, `6 km`, aucun critère défavorable (verdict favorable) ; `T2` pilote, `12 km`, vent `45 km/h` > seuil d'inconfort de test `40 km/h` (1 défavorable) ; `T3` pilote, `40 km` ; `T_NP` hors panel pilote, `5 km` |
| Spots (`db-test`, zone météo `OUEST-COTIER`) | `SP1` `5 km`, vent défavorable (1) ; `SP2` `10 km`, vent et houle défavorables (2) ; `SP3` `45 km` ; `SP_HORS` Maurice ; `SP4` à `4 km` de Saint-Philippe, aucun sentier pilote à moins de `15 km` |
| Sources simulées (nominal) | Météo `HAUTS-OUEST` et `OUEST-COTIER` MAJ `2026-06-15T08:00+04:00` ; marines MAJ `2026-06-15T07:30+04:00` ; vigilances MAJ `2026-06-15T08:30+04:00`, aucune vigilance majeure |
| Sources simulées (dégradé) | E1 : marines indisponibles, dernière MAJ `2026-06-14T20:00+04:00` ; E2 : marines et météo `OUEST-COTIER` indisponibles |
| Catalogue (`AC-9`) | Variante D : critère `houle` déclaré sans source gratuite |
| Profil | Utilisateur authentifié, classement `1. trail, 2. pêche` |

## Résultat attendu, calculé à la main

| Scénario / `AC` | Résultat exact attendu | Calcul |
|---|---|---|
| Anonyme (`AC-7`) | `HTTP 401`, corps `{ message }`, aucune comparaison | `R-16`, garde de session |
| Créneau (`AC-1`, cas limite 2) | `dateEvaluee = 2026-06-15` ; A : `[09:00 ; 11:00[` ; B : `[15:00 ; 17:00[` | `120 min` sur place, trajet `35 min` non déduit |
| Candidats (`AC-2`, `AC-8`) | Évalués : `T1`, `T2`, `SP1`, `SP2` ; absents : `T3`, `T_NP`, `SP3`, `SP_HORS` | `T3` `40 km` et `SP3` `45 km` > `15 km` ; `T_NP` hors panel ; `SP_HORS` hors La Réunion |
| Scores (`AC-1`, `AC-3`) | `scoreTrail = 100`, `scorePeche = 75`, `activiteLaPlusPropice = "trail"` ; aucun identifiant ni nom de `T1`, `T2`, `SP1`, `SP2` dans la réponse | Trail : `max(100 − 0, 100 − 25) = 100` ; pêche : `max(100 − 25, 100 − 50) = 75` ; écart `25 ≥ 10` → pas de départage `R-12` ; pêche `75 ≥ 40` → pas de double défavorable |
| Justification (`AC-1`) | `justification` non vide, sans nom ni identifiant de candidat | `REQ-028` « justifié » (contenu exact non défini par la spec) |
| Dates (`AC-6`, conditionnel) | Pour chaque info externe présente dans la justification, sa date : météo `08:00`, marines `07:30`, vigilances `08:30` (`2026-06-15`, `+04:00`) ; le test n'exige pas que ces infos soient présentes | `REQ-104` ; présence d'infos externes dans la justification non définie |
| Hors Réunion (`AC-4`) | `HTTP 400`, `{ message }` explicite hors périmètre, aucun score | Contrainte 4, `CDC §6` |
| Sans source gratuite (`AC-9`) | `criteresRetiresSansSource = ["houle"]` signalé ; `scorePeche = 75` | `SP2` : `100 − 25 (vent) = 75` ; `SP1` : `75` |
| Marines indisponibles (`AC-5`, E1) | Message nommant la zone `OUEST-COTIER` (pas de spot nommé), dernière date `2026-06-14T20:00+04:00` ; houle non évaluable ; `scorePeche = 75` ; aucune valeur de houle inventée | Calcul partiel : `SP1` `75`, `SP2` `100 − 25 (vent) = 75` |
| Pêche sans aucune source (`AC-5`, E2) | `peche.evaluable = false`, `scorePeche = null`, message pour `OUEST-COTIER`, aucune valeur inventée | Cas limite 5 : aucune source ne permet d'évaluer la pêche |
| Ensemble vide (cas limite 6) | Dans les deux variantes : `HTTP 200`, message explicite d'absence de données comparables, `scoreTrail = null`, `scorePeche = null`, `activiteLaPlusPropice = null` | Saint-Philippe : aucun sentier pilote à moins de `15 km`, `SP4` seul ne suffit pas ; Saint-Paul sans spot : `T1`, `T2` seuls ne suffisent pas |

## Ce que ce cas ne vérifie pas

- Le double défavorable, la vigilance officielle majeure, l'indisponibilité partielle des vigilances et l'effet d'une activité « non évaluable » sur le double défavorable → `CASE-COMP-02` ;
- L'effet des pluies récentes indisponibles (`R-10`), traité comme toute autre source indisponible ;
- L'équivalence des scores et le départage par les sports favoris (`R-12`) → `CASE-COMP-03` ;
- La désignation de l'activité la plus propice quand l'autre activité est « non évaluable » (non définie par la spec) ;
- Le comportement si le temps disponible ou le point de départ n'est pas saisi (cas limite 8, non défini) ;
- La détection de fraîcheur et la nomenclature générale des messages → `SPEC-METEO-06` ; le verdict trail → `CASE-CALC-*` ; l'écran hors connexion → `CASE-ARCH-21` ; le parcours de démonstration → `CASE-ARCH-35`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_COMP_01_score_comparatif_candidats_proches_sources_et_acces`
**Fichier :** `server/tests/tests-integration/comp/case-comp-01.test.ts`

## Revue du test automatisé

- [ ] Le test reprend l'horloge `2026-06-15T09:00:00+04:00`, le rayon `15 km` et la table comparateur de test injectés.
- [ ] Le test vérifie le `401` anonyme (`AC-7`) et le `400` hors Réunion (`AC-4`).
- [ ] Le test vérifie la liste exacte des candidats évalués et écartés (`AC-2`, `AC-8`), les scores `100` / `75` et l'absence de tout nom de sentier ou de spot dans la réponse (`AC-1`, `AC-3`).
- [ ] Le test vérifie une justification non vide (`AC-1`), la date de chaque information externe présente dans la justification sans exiger sa présence (`AC-6`), le retrait signalé de la houle (`AC-9`), le calcul partiel puis la pêche « non évaluable » sans valeur inventée (`AC-5`) et les deux variantes d'ensemble vide (cas limite 6).
- [ ] Le test échoue si le filtre « proches » ou « panel pilote » est retiré, ou si une valeur de remplacement est produite pour une source indisponible.
- [ ] Le nom du test contient `CASE_COMP_01`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*
