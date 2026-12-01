# CASE-CALC-05 — Allure de randonnée vs allure de trail déduite du palier de niveau VMA

**Spécification :** `SPEC-CALC-01`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-003`, `ADR-008`, `ADR-011`

## Ce que ce cas protège

Conformément à la décision d'équipe validée le 26/11/2026 (`SPEC-CALC-01` AC-5), l'allure de base utilisée pour estimer les temps (randonnée vs trail, chacune égale à un `% VMA` paramétrable dans `SPEC-ARCH-05`) est déduite automatiquement du palier de niveau VMA (`R-20`) de l'utilisateur : le palier bas (ainsi que la VMA par défaut) applique l'allure de randonnée, et le palier haut applique l'allure de trail.

## Cas

```gherkin
Étant donné une table de paliers VMA ("débutant" < 11 km/h -> allure randonnée ; "confirmé" >= 14 km/h -> allure trail)
Et deux pourcentages paramétrés : allure randonnée = 50 % VMA, allure trail = 70 % VMA
Et deux utilisateurs : U1 (VMA = 10 km/h, palier bas) et U2 (VMA = 16 km/h, palier haut)
Quand le temps d'un même tronçon plat de 5,6 km est calculé pour U1 et pour U2
Alors U1 utilise l'allure de randonnée (50 % de 10 = 5,0 km/h) soit 67,2 min
Et U2 utilise l'allure de trail (70 % de 16 = 11,2 km/h) soit 30,0 min
Et aucun utilisateur sans VMA n'obtient l'allure trail par défaut (allure randonnée appliquée)
```

## Données

| Élément | Valeur |
|---|---:|
| Paliers et modes associés | `débutant` (`< 11 km/h`, `randonnee`), `confirmé` (`>= 14 km/h`, `trail`) |
| Paramètres `% VMA` d'essai | `randonnee = 50 %`, `trail = 70 %` |
| Tronçon test | `5,6 km` plat (`0 m D+`) |
| Profils comparés | `U1` (`10 km/h`), `U2` (`16 km/h`), `U_defaut` (`VMA = null`, `vmaDefaut = 9 km/h`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Allure et temps `U1` (`randonnee`) | `5,0 km/h` → `67,2 min` | `(10 × 0,50) = 5,0 km/h` ; `5,6 / 5,0 × 60 = 67,2 min` |
| Allure et temps `U2` (`trail`) | `11,2 km/h` → `30,0 min` | `(16 × 0,70) = 11,2 km/h` ; `5,6 / 11,2 × 60 = 30,0 min` |
| Mode appliqué à `U_defaut` | `randonnee` (`4,5 km/h`) | `vmaDefaut` au palier le plus bas |

## Ce que ce cas ne vérifie pas

- La classification pure de niveau par paliers VMA → `CASE-CALC-06`, `CASE-CALC-07` ;
- L'arrêt en recette des paliers intermédiaires (`R-20`) → `CASE-CALC-36`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_05_allure_randonnee_vs_trail_selon_palier_vma`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-05.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la déduction automatique du mode (`randonnee` vs `trail`) selon le palier VMA et les `% VMA` paramétrés.
- [ ] Le test vérifie que l'allure par défaut (`VMA = null`) applique bien l'allure randonnée.
- [ ] Le nom du test contient `CASE_CALC_05`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

