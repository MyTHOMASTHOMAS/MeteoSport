# CASE-ARCH-26 — Bannissement absolu du type any (no-explicit-any) dans shared/, web/ et server/

**Spécification :** `SPEC-ARCH-08`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-001`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

L'utilisation du type `any` (en annotation explicite, cast `as any` / `<any>`, argument générique ou directive `@ts-ignore` contournant le compilateur) désactive silencieusement la sûreté du typage TypeScript et laisse passer des données externes non validées dans les moteurs ou l'API. Tout flux dynamique doit être typé `unknown` puis validé par schéma Zod (`SPEC-ARCH-08`, `ADR-012` point 3).

## Cas

```gherkin
Étant donné l'ensemble des fichiers ".ts" et ".tsx" situés sous "shared/src/", "web/src/" et "server/src/"
Quand on analyse l'AST TypeScript et les commentaires de contournement
Alors aucune occurrence du nœud "AnyKeyword" (annotation ": any", cast "as any", générique "<any>", tableau "any[]") n'existe
Et aucune directive "@ts-ignore" n'est présente ("@ts-expect-error" n'étant admise qu'avec justification explicite)
```

## Données

| Élément | Valeur |
|---|---:|
| Périmètre analysé | `shared/src/**/*.{ts,tsx}`, `web/src/**/*.{ts,tsx}`, `server/src/**/*.{ts,tsx}` |
| Motifs interdits | `ts.SyntaxKind.AnyKeyword`, `@ts-ignore`, `@ts-expect-error` sans description |
| Outil complémentaire (`ADR-012`) | `@typescript-eslint/no-explicit-any` et `@typescript-eslint/ban-ts-comment` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Occurrences AST de `AnyKeyword` | `0` | Parcours AST des trois workspaces |
| Occurrences `@ts-ignore` | `0` | Scan lexical des commentaires |

## Ce que ce cas ne vérifie pas

- La compilation `strict` + `verbatimModuleSyntax` et la validation Zod des entrées `unknown` → `CASE-ARCH-28` ;
- L'immutabilité des arguments → `CASE-ARCH-27`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_26_no_explicit_any_ban`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-26.test.ts`

## Revue du test automatisé

- [ ] Le test parcourt l'AST TypeScript des trois workspaces pour détecter tout `AnyKeyword`.
- [ ] Le test vérifie l'absence totale de `@ts-ignore`.
- [ ] Le test échoue si un cast `(payload as any)` ou un paramètre `x: any` est introduit.
- [ ] Le nom du test contient `CASE_ARCH_26`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

