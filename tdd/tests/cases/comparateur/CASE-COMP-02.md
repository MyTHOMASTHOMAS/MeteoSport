# CASE-COMP-02 — Double défavorable, vigilance officielle majeure et indisponibilité des vigilances dans le comparateur (REQ-028, R-19, R-07)

**Spécification :** `SPEC-COMP-02`
**Critère d'acceptation :** `AC-1`, `AC-2`, `AC-3`, `AC-4`, `AC-5`, `AC-6`, `AC-7`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-003`, `ADR-004`, `ADR-005`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Le comparateur ne doit jamais pousser vers une sortie quand le terrain l'interdit, ni affoler l'utilisateur sur une simple panne de source. Ce cas vérifie sur `POST /api/comparateur` : (1) quand trail et pêche sont au moins défavorables, l'application le dit et ne recommande aucune sortie, même si l'écart des scores est sous le seuil `R-12` (`AC-1`, `AC-2`) ; (2) un sentier fermé ou forcé « fermé » compte « à risque », un forçage « ouvert » garde les règles de sécurité, et une seule activité défavorable ne déclenche rien (cas limites 1 et 5) ; (3) sous vigilance officielle majeure, l'alerte prioritaire s'affiche et aucune sortie n'est jugée favorable, avec un libellé prudent (`AC-3`, cas limites 2 et 6) ; (4) une source des vigilances indisponible est signalée sans inventer « sans vigilance » (`AC-4`) ; (5) cette indisponibilité partielle, comme une activité entièrement « non évaluable », ne déclenche pas à elle seule le double défavorable (`AC-7`, cas limite 8) ; (6) les dates des informations externes affichées (`AC-5`) ; (7) le refus d'accès sans compte (`AC-6`).

## Cas

```gherkin
Étant donné l'application Express démarrée sur "db-test" avec Horloge.maintenant() fixée au 2026-06-15T09:00:00+04:00 (TZ=UTC), des sources simulées et la table comparateur de test injectée
Et un utilisateur authentifié au classement « 1. trail, 2. pêche », point de départ Saint-Paul, 120 min disponibles
Et deux sentiers du panel pilote proches T1, T2 (zone météo HAUTS-OUEST) et deux spots proches SP1, SP2 (zone météo OUEST-COTIER)
Quand un utilisateur non authentifié appelle POST /api/comparateur (AC-6, cas limite 7)
Alors il reçoit HTTP 401 avec "{ message }" et aucune évaluation ni alerte
Quand T1 a trois critères défavorables, que T2 est forcé « fermé » par l'administrateur (R-08) et que la pêche obtient 25 (scénario B)
Alors l'application indique que les deux activités sont défavorables et ne recommande aucune sortie, sans départage R-12 malgré un écart de 0 (AC-1, AC-2, cas limites 3 et 5)
Et le score comparatif reste affiché à titre explicatif
Quand T2 est à la place forcé « ouvert » alors qu'une règle de sécurité s'y déclenche (scénario B')
Alors T2 reste « à risque » et le double défavorable est maintenu
Quand T1 n'a aucun critère défavorable, T2 restant fermé (scénario C)
Alors le trail n'est pas défavorable et aucun message « aucune sortie recommandée » n'est produit (cas limite 1)
Quand une vigilance officielle majeure orange touche la zone HAUTS-OUEST et que la pêche obtient 75 (scénario D1), puis 25 (scénario D2)
Alors une alerte prioritaire R-19 datée s'affiche et aucune sortie n'est jugée favorable, sans libellé « activité la plus propice » ni « sortie favorable » (AC-3, AC-5, cas limite 6)
Et « aucune sortie recommandée » n'apparaît qu'en D2, quand la pêche est aussi défavorable (cas limite 2)
Quand la source des vigilances est indisponible (dernière donnée du 2026-06-14T17:00+04:00), T1 et T2 n'ayant aucun autre critère défavorable et la pêche obtenant 25 (scénario E1)
Alors l'indisponibilité est signalée pour la zone HAUTS-OUEST avec sa dernière date, sans statut « sans vigilance » (AC-4, cas limite 4)
Et le double défavorable n'est pas déclenché malgré les verdicts « défavorable / verdict incomplet » (AC-7, cas limite 8)
Quand, dans la même panne, T1 et T2 ont chacun un critère défavorable établi sur des données disponibles (scénario E2)
Alors le double défavorable est déclenché (cas limite 8)
Quand toutes les sources de la pêche sont indisponibles alors que le trail est défavorable comme en B (scénario E3)
Alors la pêche est « non évaluable » et le double défavorable n'est pas déclenché (AC-7)
```

## Données

*Formule du score, grille « pêche défavorable » et périmètre du « secteur » `R-19` non définis par la spec : valeurs injectées pour le test, en attente de recette / `ADR-008`. Le test rattache la vigilance à la zone météo d'au moins un candidat évalué (`SPEC-COMP-02`, « Ce qui n'est pas défini », 25/11), et traite une vigilance orange comme « majeure » selon l'hypothèse retenue par `SPEC-CALC-06` (« Ce qui n'est pas défini », 24/11 : orange, rouge et alertes cycloniques). Noms de champs indicatifs, à aligner sur `SHD-SCH-010`.*

| Élément | Valeur |
|---|---|
| Horloge (`Horloge.maintenant()`, `TZ=UTC`) | `2026-06-15T09:00:00+04:00` |
| Table comparateur de test | score d'un candidat = `100 − 25 × (nombre de critères défavorables évalués)` ; sentier « à risque » = `0` ; score d'une activité = meilleur score parmi ses candidats proches ; pêche défavorable si score `< 40` ; trail défavorable si **tous** les sentiers proches sont au moins défavorables sur des données disponibles |
| Seuil d'équivalence `R-12` (paramètre de test) | `10` points |
| Règle de sécurité de test (`T2`, scénario B') | cumul des pluies récentes `> 50 mm` → « à risque » ; valeur simulée `80 mm` |
| Scénario B | `T1` : vent, pluie, chaleur défavorables (3) ; `T2` : forçage « fermé » (`R-08`) ; `SP1` : 3 défavorables ; `SP2` : 4 défavorables |
| Scénario B' | Comme B, mais `T2` forcé « ouvert » avec cumul de pluies `80 mm` |
| Scénario C | `T1` : aucun critère défavorable ; `T2` : forçage « fermé » ; pêche comme B |
| Scénarios D1 / D2 | Vigilance `orange` sur `HAUTS-OUEST`, MAJ `2026-06-15T08:30+04:00` ; D1 : `SP1` 1 défavorable, `SP2` 2 ; D2 : pêche comme B |
| Scénario E1 | Source des vigilances indisponible, dernière MAJ `2026-06-14T17:00+04:00` ; `T1`, `T2` sans autre critère défavorable ; pêche comme B |
| Scénario E2 | Comme E1, plus vent `45 km/h` > seuil d'inconfort de test `40 km/h` sur `T1` et `T2` |
| Scénario E3 | Trail comme B ; météo `OUEST-COTIER` et données marines indisponibles (aucune source pour la pêche) |

## Résultat attendu, calculé à la main

| Scénario / `AC` | Résultat exact attendu | Calcul |
|---|---|---|
| Anonyme (`AC-6`) | `HTTP 401`, `{ message }`, aucune alerte ni évaluation | `R-16` |
| B (`AC-1`, `AC-2`) | `aucuneSortieRecommandee = true`, message « les deux activités sont défavorables », `activiteLaPlusPropice = null`, `departageFavoris = null`, `scoreTrail = 25`, `scorePeche = 25` affichés | Trail : `T1` `100 − 75 = 25` (défavorable), `T2` fermé → « à risque », `0` → tous au moins défavorables ; pêche `max(25, 0) = 25 < 40` ; écart `0 < 10` mais le double défavorable prime |
| B' (cas limite 5) | Identique à B | `T2` forcé « ouvert » mais `80 mm > 50 mm` → « à risque » |
| C (cas limite 1) | `aucuneSortieRecommandee = false`, `activiteLaPlusPropice = "trail"` | `T1` favorable (`100`) → trail non défavorable ; écart `100 − 25 = 75 ≥ 10` |
| D1 (`AC-3`, `AC-5`, cas limite 6) | `alertePrioritaire` `R-19` nommant `HAUTS-OUEST`, datée `2026-06-15T08:30+04:00` ; `sortieJugeeFavorable = false` ; `aucuneSortieRecommandee = false` ; `activiteLaPlusPropice = null` ; scores affichés (`0` / `75`) ; aucun texte contenant « plus propice » ni « sortie favorable » | Vigilance majeure → `T1`, `T2` « à risque » ; pêche `max(75, 50) = 75 ≥ 40` → pas de double défavorable |
| D2 (cas limite 2) | Comme D1, plus `aucuneSortieRecommandee = true` | Trail « à risque » et pêche `25 < 40` |
| E1 (`AC-4`, `AC-7`, cas limite 4 et 8) | Message d'indisponibilité des vigilances pour `HAUTS-OUEST`, dernière date `2026-06-14T17:00+04:00` ; aucun champ ni texte « sans vigilance » ; `aucuneSortieRecommandee = false` ; scores affichés `scoreTrail = 100`, `scorePeche = 25` | Verdicts `T1`, `T2` « défavorable / verdict incomplet » (`SPEC-CALC-06` cas limite 9) dus au seul critère non évaluable → ne comptent pas ; score trail en calcul partiel : `100 − 0 = 100` |
| E2 (cas limite 8) | `aucuneSortieRecommandee = true` ; message d'indisponibilité maintenu | Vent défavorable établi sur données disponibles sur `T1` et `T2` → trail défavorable ; pêche `25 < 40` |
| E3 (`AC-7`, indisponibilité totale) | `peche.evaluable = false`, `scorePeche = null` ; `aucuneSortieRecommandee = false` | Trail défavorable comme B, mais une activité non évaluable ne compte jamais comme défavorable |

## Ce que ce cas ne vérifie pas

- Le calcul du score comparatif nominal, le filtre des candidats proches, le rejet hors Réunion et l'ensemble vide → `CASE-COMP-01` ;
- Le départage par les sports favoris hors double défavorable → `CASE-COMP-03` ;
- Le calcul du verdict trail et le plancher « verdict incomplet » eux-mêmes → `CASE-CALC-27` et suivants (`SPEC-CALC-06`) ;
- Le périmètre exact du « secteur » `R-19` vu du comparateur et la grille « défavorable » de la pêche (non définis par la spec) ;
- La saisie des forçages par l'administrateur → `CASE-ADMIN-*` ; la détection de la vigilance et la nomenclature des messages → `SPEC-METEO-06`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_COMP_02_double_defavorable_vigilance_et_indisponibilite_partielle`
**Fichier :** `server/tests/tests-integration/comp/case-comp-02.test.ts`

## Revue du test automatisé

- [ ] Le test reprend la table comparateur de test, le seuil `R-12` de `10` et le seuil pêche `< 40`.
- [ ] Le test vérifie le double défavorable avec écart `0` sous le seuil (`AC-1`, `AC-2`), le forçage « fermé » et le forçage « ouvert » avec règle de sécurité (B, B'), et le non-déclenchement sur une seule activité défavorable (C).
- [ ] Le test vérifie l'alerte prioritaire datée et l'absence de tout libellé « plus propice » ou « sortie favorable » sous vigilance majeure (`AC-3`, `AC-5`), avec et sans pêche défavorable (D1, D2).
- [ ] Le test vérifie qu'une source des vigilances indisponible ne produit ni « sans vigilance » (`AC-4`) ni double défavorable à elle seule (`AC-7`, E1, scores toujours affichés), que des critères défavorables disponibles le déclenchent (E2), et qu'une activité « non évaluable » ne le déclenche pas (E3).
- [ ] Le test échoue si le plancher « verdict incomplet » est compté comme défavorable dans l'agrégation, ou si le départage `R-12` est appliqué sous double défavorable.
- [ ] Le nom du test contient `CASE_COMP_02`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*
