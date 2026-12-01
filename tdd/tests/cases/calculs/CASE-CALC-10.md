# CASE-CALC-10 — Monotonie de l'influence de la chaleur sur la quantité d'eau et indifférence à l'humidité

**Spécification :** `SPEC-CALC-03`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-003`, `ADR-008`

## Ce que ce cas protège

Afin que les recommandations hydriques restent cohérentes face à la chaleur, une hausse de température ne doit jamais réduire la quantité d'eau calculée (augmentation ou maintien dans un même palier, `cas limite 7`), et le niveau d'humidité ne doit pas altérer cette quantité tant que le modèle ne l'inclut pas.

## Cas

```gherkin
Étant donné un itinéraire et un profil identiques pour une durée aller-retour fixée
Quand le calcul est effectué successivement à 18 °C, 21 °C, 23 °C et 26 °C
Alors la quantité d'eau calculée est monotone croissante (eau(26 °C) > eau(21 °C) > eau(18 °C) et eau(23 °C) >= eau(21 °C) dans un même palier)
Et une variation d'humidité de 40 % à 90 % à température constante (21 °C) laisse la quantité d'eau strictement inchangée
```

## Données

| Élément | Valeur |
|---|---|
| Durée totale aller-retour | `3,00 h` sur une zone unique |
| Paramètres `R-05` injectés | `eauBaseParHeure = 0,50 L/h` ; coefficients `< 20 °C : × 1,00`, `[20 ; 25[ : × 1,20`, `>= 25 °C : × 1,40` |
| Températures / humidités comparées | `(18 °C, 40 %)`, `(21 °C, 40 %)`, `(21 °C, 90 %)`, `(23 °C, 40 %)`, `(26 °C, 40 %)` |

## Résultat attendu, calculé à la main

| Scénario | Eau brute (`3,00 × 0,50 × coef`) | Eau arrondie (`0,25 L` sup.) | Relation vérifiée |
|---|---:|---:|---|
| `18 °C, 40 %` | `1,50 L` | `1,50 L` | Référence fraîche |
| `21 °C, 40 %` | `1,80 L` | `2,00 L` | `> 1,50 L` |
| `21 °C, 90 %` | `1,80 L` | `2,00 L` | `=== eau(21 °C, 40 %)` (humidité neutre) |
| `23 °C, 40 %` | `1,80 L` | `2,00 L` | `>= eau(21 °C, 40 %)` (`cas limite 7`, même palier) |
| `26 °C, 40 %` | `2,10 L` | `2,25 L` | `> eau(23 °C, 40 %)` |

## Ce que ce cas ne vérifie pas

- La température absente ou périmée (`R-07`) → `CASE-CALC-37` ;
- L'impact de l'augmentation de durée → `CASE-CALC-11`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_10_monotonie_chaleur_eau_et_neutralite_humidite`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-10.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la monotonicité non décroissante dans un même palier et strictement croissante entre paliers supérieurs.
- [ ] Le test vérifie qu'à température constante une hausse d'humidité ne modifie pas la quantité d'eau.
- [ ] Le nom du test contient `CASE_CALC_10`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

