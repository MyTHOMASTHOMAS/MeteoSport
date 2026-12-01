# CASE-CALC-11 — Augmentation des quantités d'eau et de nourriture avec la durée du parcours

**Spécification :** `SPEC-CALC-03`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-003`, `ADR-008`

## Ce que ce cas protège

Afin que le calcul de ravitaillement reflète bien la dépense liée à la durée totale d'effort, un parcours plus long à profil et météo identiques doit augmenter les quantités calculées d'eau et de nourriture.

## Cas

```gherkin
Étant donné un même profil et une température constante de 22 °C
Quand le calcul est exécuté pour un parcours de 3 h 00 puis pour un parcours de 6 h 00
Alors le parcours de 6 h 00 produit une quantité d'eau supérieure à celle de 3 h 00 (3,75 L > 2,00 L)
Et le parcours de 6 h 00 produit une quantité de nourriture supérieure à celle de 3 h 00 (1 500 kcal > 800 kcal)
```

## Données

| Élément | Parcours court | Parcours long |
|---|---|---|
| Durée totale aller-retour | `3,00 h` | `6,00 h` |
| Température constante | `22 °C` (`× 1,20`) | `22 °C` (`× 1,20`) |
| Paramètres `R-05` injectés | `eauBaseParHeure = 0,50 L/h` ; `caloriesBaseParHeure = 250 kcal/h` ; arrondi `0,25 L` / `100 kcal` | Identiques |

## Résultat attendu, calculé à la main

| Grandeur | Parcours `3 h 00` | Parcours `6 h 00` | Comparaison |
|---|---:|---:|---|
| Eau brute | `3,00 × 0,50 × 1,20 = 1,80 L` | `6,00 × 0,50 × 1,20 = 3,60 L` | — |
| Eau arrondie (`0,25 L` sup.) | `2,00 L` | `3,75 L` | `3,75 L > 2,00 L` |
| Nourriture brute | `3,00 × 250 = 750 kcal` | `6,00 × 250 = 1 500 kcal` | — |
| Nourriture arrondie (`100 kcal` sup.) | `800 kcal` | `1 500 kcal` | `1 500 kcal > 800 kcal` |

## Ce que ce cas ne vérifie pas

- La variation de température → `CASE-CALC-10` ;
- La durée non estimable pour absence d'altitude → `CASE-CALC-09`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_11_ravitaillement_croissant_avec_duree`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-11.test.ts`

## Revue du test automatisé

- [ ] Le test compare deux durées distinctes à profil et météo égaux et vérifie la croissance stricte eau + nourriture.
- [ ] Le nom du test contient `CASE_CALC_11`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

