# CASE-ARCH-30 — Conventions normalisées de nommage des fichiers (kebab-case.suffixe.ts / *.tsx) et identifiants

**Spécification :** `SPEC-ARCH-09`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-001`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

La lisibilité du monorepo (371 fichiers cibles) et la cohérence des règles ESLint par motif de chemin (`ADR-012` point 6) reposent sur un nommage normalisé par couche (`*.constants.ts`, `*.schema.ts`, `*.types.ts`, `*.utils.ts`, `*.engine.ts`, `*.helper.ts`, `*.lib.ts`, `*.provider.ts`, `*.repository.ts`, `*.config.ts`, `*.service.ts`, `*.controller.ts`, `*.middleware.ts`, `*.routes.ts`, `*.api.ts`, `*.store.ts`, `*.hook.ts`, `*.cli.ts`, `service-worker.ts`/`sw.ts`, `index.ts`, `dependencies.ts`, `app.ts`, `*.tsx`/`App.tsx`/`main.tsx`) et par rôle d'identifiant (`camelCase`, `PascalCase`, `use*`, `is*/has*/should*/can*`, `UPPER_SNAKE_CASE`).

## Cas

```gherkin
Étant donné l'ensemble des fichiers sources et des symboles déclarés sous "shared/src/", "web/src/" et "server/src/" (hors fichiers ambiants "*.d.ts")
Quand on exécute l'audit de nommage
Alors chaque fichier respecte le format "kebab-case.<suffixe>.ts" propre à sa couche (ou "kebab-case.tsx" / "App.tsx" / "main.tsx" en UI React)
Et les fonctions/méthodes/variables sont en "camelCase", les composants React/types/interfaces/classes en "PascalCase", les custom hooks préfixés "use*", les booléens préfixés "is*"/"has*"/"should*"/"can*" et les constantes globales en "UPPER_SNAKE_CASE"
```

## Données

| Élément | Valeur |
|---|---:|
| Suffixes `.ts` autorisés par couche | `*.constants.ts`, `*.schema.ts`, `*.types.ts`, `*.utils.ts`, `*.engine.ts`, `*.helper.ts`, `*.lib.ts`, `*.provider.ts`, `*.repository.ts`, `*.config.ts`, `*.service.ts`, `*.controller.ts`, `*.middleware.ts`, `*.routes.ts`, `*.api.ts`, `*.store.ts`, `*.hook.ts`, `*.cli.ts`, `sw.ts`/`service-worker.ts`, `index.ts`, `dependencies.ts`, `app.ts` |
| Fichiers UI autorisés | `kebab-case.tsx`, `App.tsx`, `main.tsx` ; exclusions : `*.d.ts` (ex. `vite-env.d.ts`) |
| Règles identifiants | `camelCase` (fonctions/variables), `PascalCase` (composants/types/classes), `use*` (hooks), `is/has/should/can*` (booléens), `UPPER_SNAKE_CASE` (constantes globales) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fichiers hors nomenclature `kebab-case.<suffixe>` | `0` | Contrôle regex par couche et suffixe |
| Symboles hors convention d'identifiant | `0` | Contrôle AST des déclarations exportées et locales |

## Ce que ce cas ne vérifie pas

- La complexité et l'imbrication → `CASE-ARCH-29` ;
- Les blocs TSDoc des exports publics → `CASE-ARCH-31` ;
- L'alignement exact avec les tableaux `tdd/docs/signature/` → `CASE-ARCH-32`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_30_naming_conventions_files_and_identifiers`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-30.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la conformité `kebab-case.<suffixe>.ts` de chaque fichier vis-à-vis de sa couche (en excluant `*.d.ts`).
- [ ] Le test vérifie les conventions `PascalCase`, `camelCase`, `use*`, `is*/has*/should*/can*` et `UPPER_SNAKE_CASE`.
- [ ] Le test échoue si un service est nommé `TrailService.ts` au lieu de `trail.service.ts` ou un composant nommé en `camelCase`.
- [ ] Le nom du test contient `CASE_ARCH_30`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

