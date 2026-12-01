# CASE-REF-30 — Statut de validation à la recette : critère non validé inactif en service (REQ-023)

**Spécification :** `SPEC-REF-05`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-007`, `ADR-008`

## Ce que ce cas protège

Afin de respecter la règle `REQ-023` (*les critères sont proposés par l'équipe, validés à la recette et consignés dans le référentiel*), tout critère du panel pilote doit porter explicitement son statut de validation à la recette, et un critère au statut `non validé à la recette` (`cas limite 7`) ne doit jamais être activé comme règle de sécurité ni désactiver un sentier en service, même si ses seuils météo sont dépassés.

## Cas

```gherkin
Étant donné un sentier pilote S1 portant deux critères :
  - C_VALIDE : pluie 24 h >= 50 mm, statutValidationRecette = "valide"
  - C_BROUILLON : pluie 24 h >= 10 mm, statutValidationRecette = "en_attente" / non validé à la recette (cas limite 7)
Et un cumul de pluie 24 h de 20 mm (qui dépasse C_BROUILLON mais pas C_VALIDE)
Quand l'évaluateur de critères et d'état évalue S1
Alors chaque critère expose clairement son statut de validation à la recette
Et C_BROUILLON n'est pas activé comme règle de sécurité (S1 reste disponible, non désactivé)
```

## Données

| Critère sur `S1` | Seuil pluie 24 h | Statut validation recette | Pluie observée 24 h |
|---|---:|---|---:|
| `C_VALIDE` | `>= 50 mm` | `valide` (daté `2026-11-30`) | `20 mm` (`non_declenchee`) |
| `C_BROUILLON` (`cas limite 7`) | `>= 10 mm` | `non_valide` (en attente recette) | `20 mm` (ignoré en règle active) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| Règles actives évaluées sur `S1` | Uniquement `[C_VALIDE]` (`C_BROUILLON` exclu de l'activation) |
| Statut de `S1` à `20 mm` | Disponible (`estDesactive = false`), zéro déclenchement attribué à `C_BROUILLON` |

## Ce que ce cas ne vérifie pas

- L'activation une fois `statutValidationRecette` passé à `valide` → `CASE-REF-26`, `CASE-CALC-23`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_30_critere_non_valide_a_la_recette_inactif_en_service`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-30.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la traçabilité du statut de validation recette sur chaque critère.
- [ ] Le test vérifie qu'un critère non validé à la recette ne se déclenche jamais en service même lorsque son seuil est dépassé (`cas limite 7`).
- [ ] Le nom du test contient `CASE_REF_30`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

