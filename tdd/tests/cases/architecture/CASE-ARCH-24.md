# CASE-ARCH-24 — Volumétrie des fonctions, méthodes et composants React bornée à ≤ 300 lignes physiques ou @functionExemption

**Spécification :** `SPEC-ARCH-07`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-001`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

Pour éviter les fonctions monolithiques difficiles à relire et à tester unitairement, le corps de chaque fonction, méthode ou composant React (`.ts` et `.tsx`) sous `shared/src/`, `web/src/` et `server/src/` est borné à `300` lignes physiques (mesurées selon la même formule que `CASE-ARCH-23`, hors lignes d'accolades `{`/`}` seules). Au-delà, `@functionExemption <motif>` avec raison non vide dans le bloc TSDoc immédiatement précédent est requis.

## Cas

```gherkin
Étant donné l'ensemble des fonctions, méthodes, fonctions fléchées et composants React sous "shared/src/", "web/src/" et "server/src/"
Quand on mesure la longueur physique de leur corps ("BlockStatement" hors lignes "{"/"}" seules, ou expression de fonction fléchée)
Alors tout corps de taille <= 300 lignes est conforme sans exemption
Et tout corps de taille > 300 lignes n'est conforme que si le bloc TSDoc immédiatement précédent porte "@functionExemption" suivi d'une raison non vide
```

## Données

| Élément | Valeur |
|---|---:|
| Nœuds AST mesurés | `FunctionDeclaration`, `FunctionExpression`, `ArrowFunctionExpression`, `MethodDeclaration` |
| Seuil unique | `≤ 300` lignes physiques (hors TSDoc, blancs consécutifs = `0`, `{`/`}` seules exclues) |
| Balise requise si `> 300` | `@functionExemption <motif>` dans le bloc TSDoc immédiatement précédent |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fonctions `> 300` lignes sans `@functionExemption <motif>` | `0` | Parcours AST des corps de fonctions sur les 3 workspaces |

## Ce que ce cas ne vérifie pas

- La taille totale des fichiers → `CASE-ARCH-23` ;
- L'arité maximale des paramètres → `CASE-ARCH-25` ;
- La complexité cyclomatique et la profondeur d'imbrication → `CASE-ARCH-29`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_24_function_line_limit_300_and_exemption`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-24.test.ts`

## Revue du test automatisé

- [ ] Le test mesure les corps de fonctions, méthodes et composants React sur `shared/src/`, `web/src/` et `server/src/`.
- [ ] Le test rejette toute fonction `> 300` lignes dépourvue de `@functionExemption <motif>` non vide dans son TSDoc précédent.
- [ ] Le nom du test contient `CASE_ARCH_24`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

