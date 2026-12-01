# CASE-ARCH-05 — Pureté déclarative des couches types/ (import type exclusif, zéro runtime, verbatimModuleSyntax)

**Spécification :** `SPEC-ARCH-01`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-001`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

Les dossiers `types/` des trois workspaces (`shared/src/types/`, `server/src/types/`, `web/src/types/`) ne doivent contenir que des contrats purement déclaratifs effacés intégralement à la compilation TypeScript (`verbatimModuleSyntax: true`), sans chargement ni exécution runtime (notamment lors du `z.infer<typeof ...>` depuis `schemas/` ou `zod`).

## Cas

```gherkin
Étant donné l'ensemble des fichiers situés dans "shared/src/types/", "server/src/types/" et "web/src/types/"
Quand on inspecte leur AST et leurs déclarations d'import
Alors ils ne contiennent exclusivement que des déclarations "interface" ou "type" (incluant "z.infer<typeof ...>")
Et aucune classe instanciable, aucun "const enum" / "enum", aucune fonction exécutable ni "export const" valeur n'y est déclaré
Et toutes leurs clauses d'import utilisent exclusivement "import type" (sans aucun import de valeur runtime)
```

## Données

| Élément | Valeur |
|---|---:|
| Répertoires cibles | `shared/src/types/`, `server/src/types/`, `web/src/types/` |
| Nœuds AST autorisés | `InterfaceDeclaration`, `TypeAliasDeclaration`, `ImportDeclaration` avec `isTypeOnly === true` |
| Nœuds AST bannis | `ClassDeclaration`, `FunctionDeclaration`, `EnumDeclaration` (`enum`/`const enum`), instructions exécutables, imports de valeur |
| Exception de type notée (`signature.md` §5) | `import type` de types Express dans `server/src/types/http.types.ts` (type-only uniquement) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Déclarations runtime ou `enum` dans `*/src/types/` | `0` | Scan AST de tous les nœuds de premier niveau |
| Clauses d'import non-`type` (`isTypeOnly === false`) | `0` | Contrôle AST de chaque `ImportDeclaration` |

## Ce que ce cas ne vérifie pas

- La hiérarchie topologique globale entre couches → `CASE-ARCH-02`, `CASE-ARCH-03`, `CASE-ARCH-04` ;
- L'activation du drapeau `verbatimModuleSyntax: true` dans `tsconfig.base.json` → `CASE-ARCH-28`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_05_types_layers_declarative_purity_and_import_type`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-05.test.ts`

## Revue du test automatisé

- [ ] Le test inspecte l'AST de tous les fichiers sous `shared/src/types/`, `server/src/types/` et `web/src/types/`.
- [ ] Le test vérifie l'absence totale de classe, fonction exécutable, `const enum` / `enum` et variable runtime.
- [ ] Le test vérifie que 100 % des imports (y compris depuis `schemas/` ou `zod`) utilisent `import type`.
- [ ] Le test échoue si un `import { schema }` de valeur ou une `const enum` est ajouté dans un dossier `types/`.
- [ ] Le nom du test contient `CASE_ARCH_05`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

