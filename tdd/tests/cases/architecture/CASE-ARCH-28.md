# CASE-ARCH-28 — Compilation TypeScript stricte des trois workspaces et validation Zod depuis unknown

**Spécification :** `SPEC-ARCH-08`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-001`, `ADR-006`, `ADR-012`

## Ce que ce cas protège

Vite, Vitest et `tsx` retirent les annotations TypeScript sans vérifier les types (`ADR-012`). Pour éviter que des accès de tableau potentiellement `undefined` (`noUncheckedIndexedAccess: true`), des valeurs `null`/`undefined` implicites (`strict: true`), des imports runtime involontaires dans `types/` (`verbatimModuleSyntax: true`) ou des réponses HTTP/SQL externes non validées par Zod depuis `unknown` n'atteignent la démonstration, les trois workspaces doivent compiler sans erreur avec `tsc --noEmit`. Les types de retour explicites restent libres (sans `@returnTypeExemption`).

## Cas

```gherkin
Étant donné la configuration "tsconfig.base.json" étendue par "shared/", "web/", "server/" et "e2e/"
Quand on vérifie les options du compilateur, qu'on exécute la vérification "tsc --noEmit" sur les trois workspaces et qu'on inspecte les frontières d'entrée externe
Alors "strict: true", "noUncheckedIndexedAccess: true", "verbatimModuleSyntax: true", "noImplicitOverride: true" et "noFallthroughCasesInSwitch: true" sont activés
Et les trois workspaces compilent avec 0 erreur TypeScript (sans exigence d'exemption sur les types de retour explicites)
Et toute entrée externe (payload HTTP, env, API météo, résultat SQL pg, import REF, réponse JSON Ollama) entre en "unknown" et passe par un schéma Zod avant usage
```

## Données

| Élément | Valeur |
|---|---:|
| Options `tsconfig.base.json` (`ADR-012`) | `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`, `noImplicitOverride`, `noFallthroughCasesInSwitch` |
| Options écartées | `exactOptionalPropertyTypes` (faux positifs libs), `@returnTypeExemption` (supprimé) |
| Frontières Zod depuis `unknown` | Requêtes Express, réponses client HTTP & env `web/`, résultats SQL `pg`, API sources, imports `REF`, tables règles, config `ADR-003`, réponse Ollama |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Diagnostics d'erreur `tsc` (`shared`, `web`, `server`) | `0` | Sortie `ts.getPreEmitDiagnostics` / `tsc --noEmit` |
| Drapeaux obligatoires manquants dans `tsconfig` | `0` | Inspection JSON résolu du compilateur pour chaque workspace |

## Ce que ce cas ne vérifie pas

- Le bannissement du mot-clé `any` dans l'AST → `CASE-ARCH-26` ;
- Le formatage Prettier et les règles ESLint de style → `npm run qualite` (`ADR-012`).

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_28_strict_typescript_and_zod_unknown_boundaries`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-28.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la présence effective des 5 options strictes (dont `strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax`) dans la config résolue des 3 workspaces.
- [ ] Le test exécute la vérification TypeScript (`tsc --noEmit` / API `ts.createProgram`) sans erreur sur `shared/`, `web/` et `server/`.
- [ ] Le test vérifie la validation par schéma Zod aux frontières externes (pas de cast aveugle sans validation).
- [ ] Le nom du test contient `CASE_ARCH_28`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

