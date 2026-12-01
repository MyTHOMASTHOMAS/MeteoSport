# CASE-CALC-27 — Données absentes ou périmées : critères non évaluables, jamais favorable et verdict incomplet (R-07, REQ-103)

**Spécification :** `SPEC-CALC-06`
**Critère d'acceptation :** `AC-7`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin que la règle fondamentale de sûreté `R-07` / `REQ-103` ne produise jamais un faux verdict vert par défaut en cas de panne ou de péremption de source (prévision `cas limite 3`, pluie récente `cas limite 4`, vigilance `cas limite 9`, ou statut sentier indisponible sans forçage `R-08` actif `cas limite 11`), toute donnée manquante ou périmée doit laisser les critères dépendants à `non évaluable`, interdire `favorable` (plancher `défavorable`, ou `à risque` si un autre danger existe) et marquer `verdict incomplet`.

## Cas

```gherkin
Étant donné un horodatage courant fixé et des durées de fraîcheur configurées pour chaque source
Quand un calcul de verdict est lancé successivement avec :
  1) prévision absente ou périmée sur une zone traversée (cas limite 3)
  2) cumul de pluie récente indisponible ou périmé (cas limite 4)
  3) statut de sentier indisponible sans forçage administrateur R-08 actif (cas limite 11)
  4) prévision manquante sur une zone MAIS danger avéré (vent 85 km/h) sur une autre zone
Alors aucune valeur météo ou d'ouverture n'est inventée par défaut
Et chaque critère touché est marqué "non évaluable" avec mention explicite des données manquantes
Et les cas 1, 2 et 3 retournent un verdict "défavorable" (jamais "favorable") avec "verdict incomplet"
Et le cas 4 retourne un verdict "à risque" tout en conservant "verdict incomplet"
```

## Données

| Sous-cas | Source en défaut | Autres critères | Horloge & fraîcheur (`SPEC-ARCH-05`) |
|---|---|---|---|
| `C1` (`cas limite 3`) | Prévision `Zone B` périmée (`âge = 400 min > 360 min`) | Tous verts | `2026-06-15T06:00:00+04:00` (`TZ=UTC`) |
| `C2` (`cas limite 4`) | Pluie récente `null` | Tous verts | Idem |
| `C3` (`cas limite 11`) | Statut `Sentier S1` indisponible et aucun forçage `R-08` actif | Tous verts | Idem (NB : si un forçage `R-08` valide existe, il prime sur la source externe) |
| `C4` (combinaison danger) | Prévision `Zone B` absente | `Zone A` vent `85 km/h` (danger `>= 80 km/h`) | Idem |

## Résultat attendu, calculé à la main

| Sous-cas | Critères `non évaluable` | Verdict retourné | `verdict incomplet` |
|---|---|---|---:|
| `C1` (`cas limite 3`) | Critères horaires `Zone B` (`prévision périmée`) | `défavorable` (jamais `favorable`) | `true` |
| `C2` (`cas limite 4`) | Critère pluie récente | `défavorable` (jamais `favorable`) | `true` |
| `C3` (`cas limite 11`) | Statut d'ouverture `Sentier S1` | `défavorable` (jamais `favorable`) | `true` |
| `C4` | Critères horaires `Zone B` | `à risque` (`max(défavorable, danger)`) | `true` |

## Ce que ce cas ne vérifie pas

- Le cas spécifique de vigilance indisponible (`cas limite 9` déjà couvert dans `CASE-CALC-25`) ;
- L'heure de passage non estimable pour absence d'altitude dans le référentiel → `CASE-CALC-39` ;
- L'application du statut lors d'un forçage administrateur actif → `CASE-CALC-22`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_27_donnees_indisponibles_ou_perimees_verdict_incomplet`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-27.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie `cas limite 3`, `cas limite 4`, `cas limite 11` et la combinaison avec un danger avéré.
- [ ] Le test vérifie qu'aucun des sous-cas ne retourne `favorable` et que tous portent `verdict incomplet` + critères `non évaluable`.
- [ ] Le nom du test contient `CASE_CALC_27`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

