# CASE-ARCH-09 — Monopole absolu des imports de modules I/O et système Node.js dans server/src/libs/

**Spécification :** `SPEC-ARCH-03`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-001`, `ADR-004`, `ADR-005`, `ADR-010`, `ADR-012`

## Ce que ce cas protège

Afin que toute interaction avec le système de fichiers, le réseau ou la cryptographie soit isolée derrière des adaptateurs substituables en test, `server/src/libs/` détient le monopole exclusif des modules système I/O Node.js (`fs`, `path`, `http`, `https`, `crypto`, `child_process`, etc., avec ou sans préfixe `node:` et sous-chemins). Même le point d'entrée `server/src/index.ts` n'importe aucun module Node.js I/O et utilise uniquement l'API globale `process.on` pour `SIGINT`/`SIGTERM`.

## Cas

```gherkin
Étant donné l'arborescence complète de "server/src/" hors "server/src/libs/"
Quand on recherche les imports statiques ou dynamiques de modules Node.js I/O ou système ("node:X", "X", "X/*")
Alors aucune occurrence n'apparaît dans "types/", "utils/", "domain/", "config/", "services/", "controllers/", "middlewares/" ou "routes/"
Et "server/src/index.ts" n'importe aucun de ces modules (l'écoute de "SIGINT"/"SIGTERM" passe par "process.on" global)
```

## Données

| Élément | Valeur |
|---|---:|
| Modules I/O surveillés | `fs`, `fs/promises`, `path`, `http`, `https`, `net`, `dgram`, `tls`, `dns`, `stream`, `zlib`, `os`, `child_process`, `worker_threads`, `crypto`, `vm`, `module`, `process` (`node:X`, `X`, `X/*`) |
| Couche seule autorisée | `server/src/libs/` |
| Exceptions | `process.on('SIGINT'/'SIGTERM', ...)` global dans `server/src/index.ts` (sans `import ... from 'node:process'`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Imports Node.js I/O hors `server/src/libs/` | `0` | Scan AST de tous les fichiers `server/src/` hors `libs/` |
| Imports Node.js dans `server/src/index.ts` | `0` | Scan AST spécifique du Composition Root |

## Ce que ce cas ne vérifie pas

- Le monopole de `process.env` et `process.cwd()` → `CASE-ARCH-10` ;
- La cécité métier de `libs/` vis-à-vis de `domain/` et `config/` → `CASE-ARCH-11` ;
- Les imports I/O dans `web/src/` et `shared/src/` → `CASE-ARCH-02`, `CASE-ARCH-06`, `CASE-ARCH-12`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_09_server_libs_io_monopoly`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-09.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'équivalence stricte `node:X`, `X` et sous-chemins (`node:fs/promises`, `fs/promises`).
- [ ] Le test contrôle que seuls des fichiers sous `server/src/libs/` importent des modules Node.js d'I/O.
- [ ] Le test vérifie que `server/src/index.ts` n'importe aucun module Node.js d'I/O.
- [ ] Le test échoue si `import fs from 'fs'` ou `import 'node:crypto'` apparaît dans `services/` ou `controllers/`.
- [ ] Le nom du test contient `CASE_ARCH_09`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

