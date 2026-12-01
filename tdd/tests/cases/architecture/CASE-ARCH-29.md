# CASE-ARCH-29 — Complexité cyclomatique (CC ≤ 10 ou @complexityExemption) et profondeur d'imbrication ≤ 3 niveaux

**Spécification :** `SPEC-ARCH-09`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-001`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

Les moteurs métier (`calc`, `trail`, `peche`, `comp`, `gpx`) et les services contiennent des arbres de conditions (`R-02`, `R-07`, `R-19`). Une complexité cyclomatique excessive (`CC > 10`) ou une imbrication profonde (`> 3` niveaux de `if`/`for`/`try`/ternaire) multiplie les chemins non testés. La profondeur d'imbrication `≤ 3` est strictement non exemptable (imposant les *early returns* et l'extraction de helpers), tandis que `CC > 10` requiert `@complexityExemption <motif>` dans le bloc TSDoc immédiatement précédent.

## Cas

```gherkin
Étant donné l'ensemble des fonctions, méthodes et composants sous "shared/src/", "web/src/" et "server/src/"
Quand on calcule la complexité cyclomatique (CC = 1 + somme des contributions) et la profondeur maximale d'imbrication (réinitialisée à 0 dans chaque fonction imbriquée)
Alors chaque fonction respecte CC <= 10, ou porte "@complexityExemption" suivi d'une raison non vide dans son bloc TSDoc immédiatement précédent
Et aucune fonction ne dépasse 3 niveaux d'imbrication (règle non exemptable, même avec "@complexityExemption")
```

## Données

| Élément | Valeur |
|---|---:|
| Nœuds comptés dans `CC` | `if`, `for`, `for..in`, `for..of`, `while`, `do..while`, `catch`, `?:`, `&&`, `\|\|`, `case` (y compris `default`) |
| Seuil `CC` | `≤ 10` (ou `@complexityExemption <motif>` en TSDoc précédent) |
| Seuil d'imbrication | `≤ 3` niveaux (`if`, `switch`, boucles, `try`, ternaire — **non exemptable**, reset à `0` par fonction imbriquée) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fonctions `CC > 10` sans `@complexityExemption <motif>` | `0` | Parcours AST des graphes de contrôle |
| Fonctions à profondeur `>= 4` niveaux | `0` | Calcul récursif de profondeur AST |

## Ce que ce cas ne vérifie pas

- Le nommage des fichiers et identifiants → `CASE-ARCH-30` ;
- La présence des blocs TSDoc et l'absence d'effet de bord à l'import → `CASE-ARCH-31`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_29_cyclomatic_complexity_and_nesting_depth`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-29.test.ts`

## Revue du test automatisé

- [ ] Le test calcule exactement `CC = 1 + contributions` selon la liste AST de `SPEC-ARCH-09`.
- [ ] Le test réinitialise la profondeur d'imbrication à `0` dans chaque fonction imbriquée et rejette tout niveau `≥ 4` même en présence d'exemption.
- [ ] Le test rejette `CC = 12` sans `@complexityExemption <motif>` non vide.
- [ ] Le nom du test contient `CASE_ARCH_29`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

