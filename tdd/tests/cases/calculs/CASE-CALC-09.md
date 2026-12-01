# CASE-CALC-09 — Calcul eau et nourriture sur l'aller-retour avec arrondi supérieur et tronçon sans altitude (R-05)

**Spécification :** `SPEC-CALC-03`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-003`, `ADR-008`

## Ce que ce cas protège

Afin que le randonneur n'embarque jamais moins de ravitaillement que nécessaire, les quantités d'eau (en L, arrondies au `0,25 L` supérieur) et de nourriture (en kcal, arrondies aux `100 kcal` supérieures) doivent couvrir la durée totale aller + retour avec correction thermique tronçon par tronçon (`cas limite 3`), toujours arrondir au supérieur même juste au-dessus d'un palier (`cas limite 5`), et refuser d'estimer si un tronçon sans altitude rend la durée non estimable (`cas limite 8`).

## Cas

```gherkin
Étant donné un itinéraire aller-retour traversant deux zones à des heures et températures différentes
Et une grille de règles de ravitaillement paramétrée avec un débit de base, un apport calorique horaire et un coefficient thermique par tronçon
Quand le moteur calcule le ravitaillement du parcours
Alors la quantité d'eau (L) intègre aller + retour avec correction de température tronçon par tronçon et arrondi au quart de litre supérieur
Et la quantité de nourriture (kcal) couvre la durée aller + retour avec arrondi aux 100 kcal supérieures
Et une valeur brute juste au-dessus d'un palier (ex. 2,51 L ou 1 101 kcal) est toujours arrondie au palier supérieur (2,75 L et 1 200 kcal)
Et si un tronçon sans altitude empêche d'estimer la durée totale, le ravitaillement est marqué non estimable avec un message explicite
```

## Données

*Paramètres de règles `R-05` injectés pour le test (en attente de validation client définitive dans `tdd/docs/regles-calcul.md`) :*

| Paramètre | Valeur injectée |
|---|---|
| `eauBaseParHeure` | `0,50 L/h` |
| `caloriesBaseParHeure` | `250 kcal/h` |
| Coefficient thermique eau (`< 20 °C` / `[20 ; 25[` / `>= 25 °C`) | `× 1,00` / `× 1,20` / `× 1,40` |
| Pas d'arrondi supérieur eau / nourriture | `0,25 L` / `100 kcal` |

| Scénario | Tronçons et durées horaires (`aller + retour`) | Températures prévues |
|---|---|---|
| Parcours nominal A-R | T1 aller (`1,25 h`, Zone A) ; T2 aller (`1,50 h`, Zone B) ; T2 retour (`1,00 h`, Zone B) ; T1 retour (`1,00 h`, Zone A) | `18 °C` ; `26 °C` ; `27 °C` ; `22 °C` |
| Cas limite 5 (juste au-dessus) | Quantités brutes résultantes `2,51 L` et `1 101 kcal` (ex. `4,404 h` avec T1 `20 °C`) | `20 °C` (`× 1,20`) |
| Cas limite 8 (altitude manquante) | T1 (`1,25 h`, Zone A) + T2 (`altitude = null` → durée non estimable) | `18 °C` |

## Résultat attendu, calculé à la main

| Grandeur (Parcours nominal) | Calcul brut | Valeur attendue après arrondi supérieur |
|---|---|---|
| Eau T1 aller (`18 °C`) | `1,25 × 0,50 × 1,00 = 0,625 L` | — |
| Eau T2 aller (`26 °C`) | `1,50 × 0,50 × 1,40 = 1,050 L` | — |
| Eau T2 retour (`27 °C`) | `1,00 × 0,50 × 1,40 = 0,700 L` | — |
| Eau T1 retour (`22 °C`) | `1,00 × 0,50 × 1,20 = 0,600 L` | — |
| **Eau totale (nominal)** | `0,625 + 1,050 + 0,700 + 0,600 = 2,975 L` | **`3,00 L`** (`ceil(2,975 / 0,25) × 0,25`) |
| **Nourriture totale (nominal)** | `(1,25 + 1,50 + 1,00 + 1,00) × 250 = 1 187,5 kcal` | **`1 200 kcal`** (`ceil(1187,5 / 100) × 100`) |
| **Cas limite 5 (eau / kcal)** | `2,51 L` / `1 101 kcal` | **`2,75 L`** / **`1 200 kcal`** |
| **Cas limite 8 (altitude nulle)** | Durée totale `non estimable` | `eau = null`, `calories = null`, flag `nonEstimable = true` |

## Ce que ce cas ne vérifie pas

- La monotonicité thermique isolée et l'indépendance à l'humidité → `CASE-CALC-10` ;
- L'absence de température sur une zone (`R-07`) → `CASE-CALC-37` ;
- L'indépendance vis-à-vis des points d'eau → `CASE-CALC-13`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_09_quantites_eau_et_nourriture_aller_retour_arrondis`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-09.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'intégration aller + retour et la correction thermique tronçon par tronçon.
- [ ] Le test vérifie l'arrondi strictement supérieur aux `0,25 L` et `100 kcal` y compris juste au-dessus d'un palier.
- [ ] Le test vérifie le cas d'un tronçon sans altitude (`non estimable` sans valeur inventée).
- [ ] Le nom du test contient `CASE_CALC_09`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

