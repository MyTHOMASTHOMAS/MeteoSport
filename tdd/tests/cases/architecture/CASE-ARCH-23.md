# CASE-ARCH-23 — Volumétrie des fichiers sources (.ts et .tsx) bornée à ≤ 300 lignes physiques ou @fileExemption en ligne 1

**Spécification :** `SPEC-ARCH-07`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-001`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

Conformément à la règle 3 du kit TDD (*« Aucun code livré sans compréhension humaine »*), la taille des fichiers `.ts` et `.tsx` de `shared/src/`, `web/src/` et `server/src/` (371 modules cibles, hors `*.generated.ts`, `*.d.ts` et `tests/`) est plafonnée de façon uniforme à `300` lignes physiques. Au-delà de `300` lignes, une balise `@fileExemption <motif>` accompagnée d'une justification non vide est obligatoire dans le premier bloc TSDoc démarrant en ligne physique 1.

## Cas

```gherkin
Étant donné l'ensemble des fichiers ".ts" et ".tsx" sous "shared/src/", "web/src/" et "server/src/"
Quand on compte leurs lignes physiques (hors blocs TSDoc "/** ... */", avec "//" et "/* */" inclus, séquences de lignes blanches = 0, blanc isolé = 1)
Alors chaque fichier de taille <= 300 lignes est conforme sans exemption
Et tout fichier de taille > 300 lignes n'est conforme que si son premier bloc TSDoc en ligne physique 1 contient "@fileExemption" suivi d'une raison non vide
```

## Données

| Élément | Valeur |
|---|---:|
| Périmètre analysé | `shared/src/**/*.{ts,tsx}`, `web/src/**/*.{ts,tsx}`, `server/src/**/*.{ts,tsx}` (hors `*.d.ts`, `*.generated.ts`) |
| Règle de comptage | Hors TSDoc `/** ... */` ; `//` et `/* */` non-TSDoc inclus ; blancs consécutifs = `0` ; blanc isolé = `1` |
| Seuil unique | `≤ 300` lignes (conforme d'office) ; `> 300` (`@fileExemption <motif>` obligatoire en ligne 1) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fichiers `> 300` lignes sans `@fileExemption <motif>` en L1 | `0` | Scan AST / parseur de lignes sur les 3 workspaces |

## Ce que ce cas ne vérifie pas

- La volumétrie des corps de fonctions et composants → `CASE-ARCH-24` ;
- L'arité maximale des fonctions → `CASE-ARCH-25` ;
- La consignation des exemptions dans le rapport Markdown → `CASE-ARCH-34`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_23_file_line_limit_300_and_file_exemption`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-23.test.ts`

## Revue du test automatisé

- [ ] Le test applique exactement la règle de comptage physique (hors TSDoc, blancs consécutifs comptés 0, blanc isolé compté 1).
- [ ] Le test accepte `300` lignes sans exemption et rejette `301` lignes sans `@fileExemption <motif>` non vide en ligne 1.
- [ ] Le test rejette également une balise `@fileExemption` sans texte justificatif.
- [ ] Le nom du test contient `CASE_ARCH_23`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

