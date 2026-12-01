# CASE-CALC-35 — Changement d'un paramètre (vmaDefaut) impactant les profils concernés sans toucher au code (REQ-115)

**Spécification :** `SPEC-CALC-08`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-003`, `ADR-008`

## Ce que ce cas protège

Afin de garantir que le paramétrage métier reste pilotable sans redéploiement (`REQ-115`, `ADR-003` Option C), le passage d'une nouvelle valeur de `vmaDefaut` aux moteurs purs doit immédiatement modifier les calculs des profils sans VMA (`tempo`, `niveau`, `ravitaillement`, `heures de passage`), tout en laissant strictement inchangés les calculs des utilisateurs disposant de leur propre VMA.

## Cas

```gherkin
Étant donné un parcours aller simple de 9 km plat à allure randonnée (55 % de VMA)
Et un utilisateur U1 sans VMA (vma = null) et un utilisateur U2 avec VMA renseignée (vma = 12 km/h)
Quand vmaDefaut passe de 9 km/h (P1) à 10 km/h (P2) dans les paramètres injectés aux moteurs
Alors la durée estimée de U1 passe de 1 h 49 (109,09 min) à 1 h 38 (98,18 min) sans modification du code
Et les résultats de U2 restent strictement inchangés (1 h 22 / 81,82 min)
```

## Données

| Élément | Valeur |
|---|---|
| Parcours | `9 km`, dénivelé `0` (`allureRandonneePct = 0,55`) |
| `U1` (sans VMA) | `vma = null`, `vmaDefaut` = `9 km/h` (`P1`) puis `10 km/h` (`P2`) |
| `U2` (avec VMA) | `vma = 12 km/h` |

## Résultat attendu, calculé à la main

| Profil | Paramètre `vmaDefaut = 9` (`P1`) | Paramètre `vmaDefaut = 10` (`P2`) | Variation |
|---|---|---|---|
| `U1` (`vma = null`) | `9 / (9 × 0,55) = 1,8182 h` (`109,09 min`) | `9 / (10 × 0,55) = 1,6364 h` (`98,18 min`) | Modifié sans changer le code |
| `U2` (`vma = 12`) | `9 / (12 × 0,55) = 1,3636 h` (`81,82 min`) | `9 / (12 × 0,55) = 1,3636 h` (`81,82 min`) | Strictement inchangé |

## Ce que ce cas ne vérifie pas

- La persistance en base et le formulaire d'administration → `CASE-ADMIN-*` ;
- L'ajustement dynamique des paliers de niveau → `CASE-CALC-08`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_35_isolation_modification_parametre_vma_defaut`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-35.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'impact effectif du changement de `vmaDefaut` sur `U1` (`vma = null`).
- [ ] Le test vérifie l'invariance stricte des résultats pour `U2` (`vma = 12`).
- [ ] Le nom du test contient `CASE_CALC_35`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

