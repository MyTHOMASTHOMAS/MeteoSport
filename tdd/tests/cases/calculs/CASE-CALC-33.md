# CASE-CALC-33 — Reproductibilité absolue des calculs et invariance à l'horloge système et à l'ordre d'entrée (REQ-107)

**Spécification :** `SPEC-CALC-08`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin que les calculs métier soient purement déterministes et auditables (`REQ-107`, `ADR-008`), deux exécutions sur les mêmes entrées, les mêmes paramètres et le même horodatage explicite `now` — même lancées à des instants système différents ou avec des collections d'entrée dans un ordre différent — doivent retourner des résultats strictement égaux (y compris les grandeurs brutes et la trace avant arrondi d'affichage), sans aucune influence de `IA_ACTIVE` sur les calculs (`cas limite 1`). Le périmètre de reproductibilité est celui de `SPEC-CALC-08` : moteurs `SPEC-CALC-01`..`04` et `06` (temps, niveau, eau/nourriture, équipement, verdict) — hors sélection des points d'eau (`SPEC-CALC-05`) et hors rédaction de textes types (`SPEC-CALC-07`).

## Cas

```gherkin
Étant donné un jeu d'entrées du périmètre SPEC-CALC-01..04 et 06 (profil, itinéraire, tronçons, prévisions, vigilances, paramètres) et un horodatage explicite now = 2026-06-15T06:00:00+04:00
Quand le pipeline de calcul (temps, niveau, quantités, équipement, verdict) est exécuté une première fois avec IA_ACTIVE = false à un instant système T1
Et une seconde fois à un instant système différent T2 avec IA_ACTIVE = true et les tableaux d'entrée (prévisions, règles, critères) permutés
Alors les temps de parcours bruts et arrondis, le niveau, les quantités d'eau et nourriture, l'équipement, le verdict et les critères déclenchés sont strictement identiques champ par champ
```

## Données

| Exécution | Instant système réel | `now` injecté (`Horloge`) | Ordre des collections | `IA_ACTIVE` |
|---|---|---|---|---:|
| Exécution `E1` | `t_système_1` (`2026-06-15T07:00:00Z`) | `2026-06-15T06:00:00+04:00` | Ordre nominal | `false` |
| Exécution `E2` | `t_système_2` (`2026-12-01T18:30:00Z`) | `2026-06-15T06:00:00+04:00` | Prévisions et critères inversés | `true` |

## Résultat attendu, calculé à la main

| Grandeur comparée entre `E1` et `E2` | Critère de vérification |
|---|---|
| Durées brutes (en minutes exactes) et heures d'entrée/sortie | `deepEqual(E1.temps, E2.temps)` |
| Niveau utilisateur (`SPEC-CALC-02`) | `deepEqual(E1.niveau, E2.niveau)` |
| Eau (brute et `0,25 L`) et nourriture (brute et `100 kcal`) | `deepEqual(E1.ravitaillement, E2.ravitaillement)` |
| Liste d'équipements (ordre canonique trié) | `deepEqual(E1.equipement, E2.equipement)` |
| Verdict et critères déclenchés (`cas limite 1`) | `deepEqual(E1.verdict, E2.verdict)` |

## Ce que ce cas ne vérifie pas

- La reproductibilité de la sélection des points d'eau → `CASE-CALC-18` (`SPEC-CALC-05`) ;
- La reproductibilité des textes types / faits d'explication → `CASE-CALC-28` (`SPEC-CALC-07`) ;
- Le jeu de référence complet sur fichiers JSON → `CASE-CALC-34` ;
- La sensibilité attendue lors d'une modification volontaire de paramètre → `CASE-CALC-35`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_33_reproductibilite_absolue_et_invariance_ia`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-33.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'égalité stricte des grandeurs brutes et des sorties d'affichage du périmètre `01`–`04` + `06` entre deux instants système et après permutation des entrées.
- [ ] Le test vérifie l'indépendance des calculs vis-à-vis de `IA_ACTIVE` (`cas limite 1`).
- [ ] Le test n'exige pas l'égalité des points d'eau ni des textes types (hors `SPEC-CALC-08` AC-1).
- [ ] Le nom du test contient `CASE_CALC_33`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*
