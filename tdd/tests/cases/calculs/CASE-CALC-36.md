# CASE-CALC-36 — Conformité documentaire de tdd/docs/regles-calcul.md : références R-05 et validation client datée (ADR-008, ADR-011)

**Spécification :** `SPEC-CALC-08`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-008`, `ADR-011`

## Ce que ce cas protège

Afin qu'aucune formule empirique non sourcée ou seuil non validé par le client ne passe en recette finale (`ADR-008` point 9, `ADR-011` point 15), un test automatisé de conformité documentaire doit vérifier que le fichier `tdd/docs/regles-calcul.md` existe, que chaque formule ou seuil de temps, ravitaillement et verdict cite une référence publique identifiée (`R-05`), et que chaque règle marquée active pour les moteurs (`R-05`, `R-20`, `REQ-012`) porte une mention explicite et datée de validation client (et non un statut provisoire non validé).

## Cas

```gherkin
Étant donné le document de référence des formules tdd/docs/regles-calcul.md
Quand le vérificateur documentaire inspecte les sections Temps de parcours, Ravitaillement, Niveau utilisateur (VMA), Équipement et Verdict
Alors chaque formule ou règle de temps, quantités et verdict cite au moins une référence publique (R-05)
Et chaque règle de calcul (R-05, R-20, REQ-012) comporte une date et mention explicite de validation client (YYYY-MM-DD)
```

## Données

| Élément | Valeur |
|---|---|
| Fichier contrôlé (`ADR-008`, `ADR-011` pt 15) | `tdd/docs/regles-calcul.md` |
| Sections obligatoires | `Temps de parcours`, `Niveau VMA (R-20)`, `Ravitaillement`, `Équipement (REQ-012)`, `Verdict` |
| Mentions obligatoires vérifiées par analyse du Markdown | Référence `R-05` / source publique sur temps, quantités et verdict ; marqueur de validation client daté (`YYYY-MM-DD`) sur chaque règle |

## Résultat attendu, calculé à la main

| Contrôle | Résultat attendu |
|---|---|
| Présence de `tdd/docs/regles-calcul.md` | Fichier présent et lisible |
| Couverture des références publiques (`R-05`) | Chaque formule de temps, quantités et verdict référence sa source publique (`R-05`) |
| Validation client datée (`R-05`, `R-20`, `REQ-012`) | Aucune section sans date de validation client explicite au moment du passage au vert de ce test de recette |

## Ce que ce cas ne vérifie pas

- L'exécution numérique des formules elles-mêmes sur les sentiers pilotes → `CASE-CALC-34`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_36_conformite_documentation_regles_calcul_r05_validation`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-36.test.ts`

## Revue du test automatisé

- [ ] Le test lit réellement `tdd/docs/regles-calcul.md` sans valeur codée en dur contournant le fichier.
- [ ] Le test vérifie la présence d'une référence publique (`R-05`) sur temps, quantités et verdict et d'une validation client datée sur `R-05`, `R-20`, `REQ-012`.
- [ ] Le nom du test contient `CASE_CALC_36`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

