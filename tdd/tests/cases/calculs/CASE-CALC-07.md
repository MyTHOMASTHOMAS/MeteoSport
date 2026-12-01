# CASE-CALC-07 — Niveau déduit de la VMA par défaut sans VMA ou après retrait de consentement (R-13, R-17)

**Spécification :** `SPEC-CALC-02`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-003`, `ADR-008`

## Ce que ce cas protège

Afin que le niveau reste strictement cohérent avec l'allure par défaut (`SPEC-CALC-01` / `CASE-CALC-03`), l'absence de VMA (ou son effacement après retrait de consentement `R-13`) doit déduire le niveau à partir du paramètre unique `VMA par défaut` (situé dans le palier le plus bas par prudence) et émettre un avertissement explicite nommant la VMA.

## Cas

```gherkin
Étant donné une VMA par défaut paramétrée à 9 km/h et des paliers "débutant" [0 ; 11[, "intermédiaire" [11 ; 14[, "confirmé" >= 14
Et un profil sans VMA renseignée (VMA = null ou effacée suite au retrait de consentement R-13)
Quand le niveau de l'utilisateur est calculé
Alors le niveau retourné est celui de la VMA par défaut ("débutant")
Et un avertissement explicite informe l'utilisateur que le niveau est déduit de la VMA par défaut
```

## Données

| Élément | Valeur |
|---|---:|
| Paramètre `vmaDefaut` | `9 km/h` (inclus dans le palier le plus bas `débutant [0 ; 11[`) |
| Profils testés | `vma = null` ; profil après retrait de consentement `R-13` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Niveau retourné | `débutant` | `userLevel(vmaDefaut = 9)` ∈ `[0 ; 11[` |
| Avertissement émis | Présent, nomme `VMA` | `estDefautVma = true` |

## Ce que ce cas ne vérifie pas

- L'attribution d'un niveau avec VMA renseignée → `CASE-CALC-06` ;
- L'allure par défaut pour les temps de parcours → `CASE-CALC-03`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_07_niveau_defaut_sans_vma_et_avertissement`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-07.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie que l'absence ou l'effacement (`R-13`) de la VMA déduit le niveau depuis `vmaDefaut`.
- [ ] Le test vérifie l'émission de l'avertissement nommant la VMA (`R-17`).
- [ ] Le nom du test contient `CASE_CALC_07`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

