# CASE-CALC-37 — Température absente ou périmée sur une zone : quantité de base minimale et message nominatif (R-07, REQ-103)

**Spécification :** `SPEC-CALC-03`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin qu'une panne ou péremption météo (`R-07`, `REQ-103`, `SPEC-CALC-03` `cas limite 1`) n'amène jamais le moteur à inventer une température moyenne ou optimiste, une température manquante ou périmée sur une ou plusieurs zones traversées doit : (1) ne supposer aucune température sur la zone en défaut, (2) calculer la quantité d'eau sans majoration thermique sur cette zone et la présenter explicitement comme un **minimum** (quantité de base hors chaleur), et (3) émettre un message nommant la ou les zones concernées (`SPEC-METEO-06`).

## Cas

```gherkin
Étant donné un parcours aller-retour de 3,00 h sur Zone 1 (1,50 h à 18 °C fraîche) et Zone 2 (1,50 h dont la température est absente ou périmée)
Et des paramètres R-05 injectés (eauBaseParHeure = 0,50 L/h, arrondi sup. 0,25 L, coef < 20 °C = 1,00)
Quand le ravitaillement est calculé sous horloge explicite
Alors aucune température n'est supposée pour Zone 2
Et la quantité d'eau calculée correspond à la quantité de base sans majoration chaleur (1,50 L), qualifiée explicitement de "minimum"
Et un message explicite nomme "Zone 2" et indique que la majoration chaleur n'a pas pu être appliquée faute de température disponible
```

## Données

| Élément | Valeur |
|---|---|
| Horloge (`Horloge.maintenant()`) | `2026-06-15T06:00:00+04:00` (`TZ=UTC`) ; fraîcheur max `360 min` |
| `Zone 1` (`1,50 h`) | Température fraîche `18 °C` (`× 1,00`) |
| `Zone 2` (`1,50 h`) | Cas A : `temperature = null` ; Cas B : prévision collectée à `2026-06-14T22:00:00+04:00` (`8 h > 6 h`, périmée) |
| Paramètres `R-05` injectés | `eauBaseParHeure = 0,50 L/h` ; `caloriesBaseParHeure = 250 kcal/h` |

## Résultat attendu, calculé à la main

| Grandeur | Calcul | Valeur attendue |
|---|---|---|
| Eau Zone 1 + Zone 2 (base sans majoration sur Zone 2) | `(1,50 × 0,50 × 1,00) + (1,50 × 0,50 × 1,00) = 1,50 L` | **`1,50 L`**, `estMinimumEau = true` |
| Nourriture totale | `(1,50 + 1,50) × 250 = 750 kcal` | **`800 kcal`** (`ceil(750 / 100) × 100`) |
| Message explicite (`SPEC-METEO-06`) | — | Présent, nomme `Zone 2` et indique que la majoration chaleur n'a pas pu être appliquée |

## Ce que ce cas ne vérifie pas

- La monotonicité lorsque toutes les températures sont disponibles → `CASE-CALC-10` ;
- L'équipement face à une prévision manquante → `CASE-CALC-17`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_37_eau_minimum_et_message_si_temperature_absente_ou_perimee`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-37.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie les deux sous-cas (`température null` et `prévision périmée`) sans valeur inventée.
- [ ] Le test vérifie la qualification en minimum (`estMinimumEau = true`) et la mention nominative de `Zone 2` (`SPEC-METEO-06`).
- [ ] Le nom du test contient `CASE_CALC_37`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

