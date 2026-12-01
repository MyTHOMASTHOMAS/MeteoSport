# CASE-COMP-03 — Équivalence des scores départagée par l'ordre des sports favoris (R-12, REQ-028)

**Spécification :** `SPEC-COMP-03`
**Critère d'acceptation :** `AC-1`, `AC-2`, `AC-3`, `AC-4`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-003`, `ADR-004`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Quand trail et pêche se valent, seul l'ordre des sports favoris du profil doit trancher, et seulement dans ce cas (`R-12`). Ce cas vérifie sur `POST /api/comparateur` : (1) sous le seuil paramétrable, le départage suit uniquement le classement du profil, et l'inverser inverse le résultat (`AC-1`) ; (2) à un écart égal au seuil, aucun départage n'est appliqué (`AC-2`, cas limite 1) ; (3) le double défavorable prime sur le départage (cas limite 2) ; (4) sous vigilance officielle majeure, l'alerte `R-19` s'affiche et aucune sortie n'est jugée favorable même après départage (`AC-3`, cas limite 3) ; (5) un classement absent ou corrompu ne donne aucun départage ni préférence inventée ; (6) le refus d'accès sans compte (`AC-4`). Si la règle saute, le comparateur favorise un sport pour de mauvaises raisons ou laisse croire qu'une sortie est favorable sous vigilance.

## Cas

```gherkin
Étant donné l'application Express démarrée sur "db-test" avec Horloge.maintenant() fixée au 2026-06-15T09:00:00+04:00 (TZ=UTC), des sources simulées et la table comparateur de test injectée
Et un seuil d'équivalence R-12 paramétré à 25 points (ADR-003)
Et un point de départ Saint-Paul, 120 min disponibles, deux sentiers du panel pilote proches T1, T2 (zone HAUTS-OUEST) et deux spots proches SP1, SP2 (zone OUEST-COTIER)
Quand un utilisateur non authentifié appelle POST /api/comparateur (AC-4, cas limite 4)
Alors il reçoit HTTP 401 avec "{ message }", sans comparaison ni départage
Quand trail et pêche obtiennent tous deux 75, pour un profil « 1. pêche, 2. trail » puis « 1. trail, 2. pêche » (scénario A)
Alors l'activité retenue est la pêche, puis le trail, au seul titre de l'ordre des sports favoris (AC-1)
Quand le trail obtient 100 et la pêche 75, pour un profil « 1. pêche, 2. trail » (scénario B)
Alors aucun départage R-12 n'est appliqué et l'activité la plus propice est le trail (AC-2, cas limite 1)
Quand trail et pêche sont tous deux défavorables à 25 (scénario C)
Alors aucune sortie n'est recommandée et aucun départage n'est produit (cas limite 2)
Quand trail et pêche obtiennent 75 sous une vigilance officielle majeure orange sur la zone OUEST-COTIER, profil « 1. pêche, 2. trail » (scénario D)
Alors le départage désigne la pêche, l'alerte prioritaire R-19 s'affiche et aucune sortie n'est jugée favorable, sans libellé « sortie favorable » ni « activité propice » (AC-3, cas limite 3)
Quand trail et pêche obtiennent 75 pour un profil dont le classement est absent (scénario E)
Alors aucun départage n'est appliqué, aucune préférence n'est inventée et l'utilisateur est invité à renseigner son classement
```

## Données

*Formule du score et valeur du seuil `R-12` non définies par la spec : valeurs injectées pour le test, en attente de recette / `ADR-008`. Le seuil vaut `25` ici pour placer la frontière sur un écart atteignable avec la table de test. Une vigilance orange est traitée comme « majeure » selon l'hypothèse retenue par `SPEC-CALC-06` (« Ce qui n'est pas défini », 24/11). Noms de champs indicatifs, à aligner sur `SHD-SCH-010`.*

| Élément | Valeur |
|---|---|
| Horloge (`Horloge.maintenant()`, `TZ=UTC`) | `2026-06-15T09:00:00+04:00` |
| Table comparateur de test | score d'un candidat = `100 − 25 × (nombre de critères défavorables évalués)` ; sentier « à risque » = `0` ; score d'une activité = meilleur score parmi ses candidats proches ; pêche défavorable si score `< 40` ; trail défavorable si tous les sentiers proches sont au moins défavorables |
| Seuil d'équivalence `R-12` (paramètre `ADR-003` de test) | `25` points ; équivalence si écart `< 25` |
| Scénarios A, D, E | `T1` 1 défavorable, `T2` 2 ; `SP1` 1 défavorable, `SP2` 2 |
| Scénario B | `T1` aucun défavorable, `T2` 1 ; `SP1` 1, `SP2` 2 |
| Scénario C | `T1` 3 défavorables, `T2` 4 ; `SP1` 3, `SP2` 4 |
| Vigilance (scénario D) | `orange` sur `OUEST-COTIER`, MAJ `2026-06-15T08:30+04:00` ; aucune vigilance sur `HAUTS-OUEST` |
| Classements de profil (`SHD-CST-002`) | `["peche", "trail"]` ; `["trail", "peche"]` ; scénario E : classement absent (`null`) en base `db-test` |

## Résultat attendu, calculé à la main

| Scénario / `AC` | Résultat exact attendu | Calcul |
|---|---|---|
| Anonyme (`AC-4`) | `HTTP 401`, `{ message }`, aucun départage | `R-16` |
| A (`AC-1`) | Profil `pêche` d'abord : `departageFavoris = "peche"` ; profil `trail` d'abord : `departageFavoris = "trail"` ; scores `75` / `75` inchangés | Trail `max(75, 50) = 75` ; pêche `max(75, 50) = 75` ; écart `0 < 25` |
| B (`AC-2`, cas limite 1) | `departageFavoris = null`, `activiteLaPlusPropice = "trail"` malgré le profil `pêche` d'abord | Trail `100`, pêche `75` ; écart `25`, pas `< 25` |
| C (cas limite 2) | `aucuneSortieRecommandee = true`, `departageFavoris = null`, `activiteLaPlusPropice = null` | Trail : `T1` `25`, `T2` `0`, tous défavorables ; pêche `25 < 40` ; écart `0 < 25` mais le double défavorable prime |
| D (`AC-3`, cas limite 3) | `departageFavoris = "peche"`, `alertePrioritaire` `R-19` sur `OUEST-COTIER` ; `sortieJugeeFavorable = false` ; aucun texte contenant « sortie favorable » ni « activité propice » | Écart `0 < 25` ; vigilance sur la zone des spots, sans effet sur les verdicts de `T1`, `T2` ; elle ne modifie pas le score des spots mais les rend non favorables (`SPEC-PECHE-02` `AC-8`) |
| E (classement absent) | `departageFavoris = null`, message invitant à renseigner le classement, aucune activité désignée au titre de `R-12` | `SPEC-COMP-03`, « Ce qui n'est pas défini », décision du 30/11/2026 |

## Ce que ce cas ne vérifie pas

- Le calcul du score comparatif, le filtre des candidats proches et les sources indisponibles → `CASE-COMP-01` ;
- Le double défavorable en tant que tel (déclenchement, agrégation des sentiers, vigilance sur la zone des sentiers) → `CASE-COMP-02` ;
- La saisie et la modification du classement des sports favoris → `CASE-AUTH-37`, `CASE-AUTH-38` (`SPEC-AUTH-07`) ;
- Le mécanisme de paramétrage du seuil sans recompilation → `CASE-ARCH-16` (`SPEC-ARCH-05`).

---

## Test automatisé

**Nom attendu :**
`test_CASE_COMP_03_equivalence_departage_sports_favoris`
**Fichier :** `server/tests/tests-integration/comp/case-comp-03.test.ts`

## Revue du test automatisé

- [ ] Le test reprend le seuil `R-12` de `25` points et la table comparateur de test injectés.
- [ ] Le test vérifie que l'inversion du classement inverse le départage à scores égaux (`AC-1`), et qu'un écart égal au seuil n'en produit aucun (`AC-2`).
- [ ] Le test vérifie la priorité du double défavorable (C) et l'alerte `R-19` sans libellé « sortie favorable » ni « activité propice » après départage (`AC-3`).
- [ ] Le test vérifie le `401` anonyme (`AC-4`) et l'absence de préférence inventée si le classement manque (E).
- [ ] Le test échoue si la comparaison au seuil devient `≤` au lieu de `<`, ou si un autre élément du profil influe sur le départage.
- [ ] Le nom du test contient `CASE_COMP_03`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*
