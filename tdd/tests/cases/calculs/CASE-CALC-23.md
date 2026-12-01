# CASE-CALC-23 — Application cumulative des règles propres aux sentiers pilotes et de la grille générale (R-06)

**Spécification :** `SPEC-CALC-06`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-003`, `ADR-008`

## Ce que ce cas protège

Afin que les dangers spécifiques calibrés sur les sentiers du panel pilote (`R-06`, ex. radier submersible en cas de pluie récente ou forte intensité, boue glissante) soient toujours pris en compte, le moteur doit appliquer cumulativement la grille générale et les règles propres du sentier pilote à son heure de passage.

## Cas

```gherkin
Étant donné le sentier pilote S2 configuré avec une règle propre "radier submersible : danger dès pluie horaire >= 3 mm/h à l'heure de passage"
Et une grille générale dont le seuil danger pluie est >= 10 mm/h (inconfort >= 2 mm/h)
Quand S2 est traversé à 09:00 sous une pluie prévue de 4,0 mm/h
Alors la grille générale déclenche l'inconfort pluie ET la règle propre du sentier pilote S2 déclenche le danger "radier submersible" à 09:00
Et le verdict résultant est "à risque" (gravité maximale des deux jeux de règles)
```

## Données

| Élément | Valeur |
|---|---|
| Sentier traversé | `S2` (`estPilote = true`, `Zone C`, `aller` à `09:00`) |
| Règle propre `R-06` de `S2` | `radier submersible` : `pluie >= 3 mm/h` → `à risque` |
| Grille générale | `pluie >= 2 mm/h` → `défavorable` ; `pluie >= 10 mm/h` → `à risque` |
| Prévision `Zone C` (`09:00`) | `pluie = 4,0 mm/h`, `vent = 15 km/h`, `21 °C` |

## Résultat attendu, calculé à la main

| Règle évaluée | Seuils comparés | Verdict / Critère produit |
|---|---|---|
| Grille générale (`pluie 4,0 mm/h`) | `2 <= 4,0 < 10` | Critère grille générale : `défavorable` |
| Règle sentier pilote `S2` (`4,0 >= 3`) | `4,0 >= 3` | Critère sentier `S2` : `radier submersible` (`Zone C`, `09:00`, `aller`) → `à risque` |
| **Verdict global** | `max(défavorable, à risque)` | **`à risque`** (cumul effectif des deux règles) |

## Ce que ce cas ne vérifie pas

- Les sentiers hors panel pilote ou les itinéraires mixtes → `CASE-CALC-24` ;
- La pluie récente sur 48 h → `CASE-CALC-26`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_23_regles_propres_sentiers_pilotes_et_grille_generale`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-23.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie que la règle propre `R-06` du sentier pilote s'ajoute à la grille générale sans l'écraser.
- [ ] Le test vérifie le passage au verdict `à risque` quand seule la règle sentier pilote atteint le seuil de danger.
- [ ] Le nom du test contient `CASE_CALC_23`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

