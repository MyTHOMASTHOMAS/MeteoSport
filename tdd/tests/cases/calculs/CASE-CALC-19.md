# CASE-CALC-19 — Mention obligatoire R-09 toujours présente lors de l'affichage des points d'eau

**Spécification :** `SPEC-CALC-05`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`

## Ce que ce cas protège

Afin de satisfaire la contrainte de sécurité `R-09` (*un point d'eau référencé peut être sec, coupé ou non potable*), chaque résultat de points d'eau retourné par le moteur doit systématiquement porter l'avertissement obligatoire « disponibilité variable — emporter toute sa réserve d'eau », sans jamais pouvoir être masqué même après consultation préalable (`cas limite 3`).

## Cas

```gherkin
Étant donné un itinéraire avec 2 points d'eau trouvés et un indicateur d'historique utilisateur "avertissementDejaVu = true" (cas limite 3)
Quand le module de points d'eau produit son résultat pour affichage
Alors l'avertissement obligatoire R-09 (disponibilité variable, emporter toute sa réserve d'eau) est systématiquement présent et actif
```

## Données

| Élément | Valeur |
|---|---|
| Points d'eau dans le rayon | `2` (`P1`, `P4`) |
| Contexte éventuel de session | Requête répétée / `avertissementDejaVu = true` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| `avertissementObligatoireR09` | Non vide, obligatoire (`masquable = false`), contient la consigne de disponibilité variable et d'emporter toute sa réserve d'eau |
| Points d'eau retournés | `["P1", "P4"]` + `avertissementObligatoireR09` présent |

## Ce que ce cas ne vérifie pas

- Le cas sans aucun point d'eau connu → `CASE-CALC-20` ;
- L'indisponibilité de la source de points d'eau (`R-07`) → `CASE-CALC-38`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_19_mention_obligatoire_r09_toujours_presente`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-19.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la présence permanente de la mention `R-09` (non masquable, même sur appels répétés).
- [ ] Le nom du test contient `CASE_CALC_19`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

