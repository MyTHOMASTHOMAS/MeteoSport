# CASE-ARCH-06 — Pureté zéro-I/O de server/src/domain/ et shared/src/ (zéro module Node.js, zéro process.env/cwd, zéro fetch)

**Spécification :** `SPEC-ARCH-02`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`, `ADR-010`, `ADR-012`

## Ce que ce cas protège

Les moteurs métier de `server/src/domain/` (`calc`, `trail`, `peche`, `comp`, `gpx`, `meteo`, `referential`, `auth`, `admin`, etc. — 60 modules `SRV-DOM`) et le socle partagé `shared/src/` (40 modules `SHD-*`) doivent rester strictement exempts d'I/O et de couplage OS/réseau. Toute fuite vers `fs`, `http`, `process.env` ou `fetch` briserait l'isomorphisme et la reproductibilité exigée par `REQ-107` et `R-05`.

## Cas

```gherkin
Étant donné l'ensemble des fichiers situés sous "server/src/domain/" et "shared/src/"
Quand on inspecte leur AST à la recherche d'imports système et d'accès réseau/environnement
Alors aucun module système Node.js ("fs", "fs/promises", "child_process", "worker_threads", "net", "dgram", "tls", "dns", "http", "https", "stream", "zlib", "crypto", "os", "path", "url", "vm", "module", "process"), avec ou sans préfixe "node:" ni sous-chemin, n'est importé
Et aucun accès à "process.env", "process.cwd()", "fetch" ou "WebSocket" n'apparaît
```

## Données

| Élément | Valeur |
|---|---:|
| Répertoires cibles | `server/src/domain/` (`60` modules) et `shared/src/` (`40` modules) |
| Modules Node.js bannis | `fs`, `child_process`, `worker_threads`, `net`, `dgram`, `tls`, `dns`, `http`, `https`, `stream`, `zlib`, `crypto`, `os`, `path`, `url`, `vm`, `module`, `process` (équivalence stricte `node:X`, `X`, `X/*`) |
| Symboles globaux bannis | `process.env`, `process.cwd()`, `fetch`, `WebSocket` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Imports système Node.js dans `domain/` + `shared/` | `0` | Scan AST des clauses `import`/`require` statiques et dynamiques |
| Accès `process.env` / `process.cwd()` / `fetch` | `0` | Scan AST des expressions et identifiants |

## Ce que ce cas ne vérifie pas

- L'interdiction de `Math.random()`, `Date.now()`, `new Date()` et du client IA dans `domain/` → `CASE-ARCH-07` ;
- L'exécution synchrone et le déterminisme comportemental des moteurs → `CASE-ARCH-08` ;
- Le monopole des I/O dans `server/src/libs/` → `CASE-ARCH-09`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_06_domain_and_shared_zero_io`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-06.test.ts`

## Revue du test automatisé

- [ ] Le test scanne tous les fichiers sous `server/src/domain/` et `shared/src/`.
- [ ] Le test détecte les formes avec préfixe `node:`, nues et avec sous-chemins (`node:fs/promises`, `fs/promises`, `fs`).
- [ ] Le test vérifie l'absence de `process.env`, `process.cwd()`, `fetch` et `WebSocket`.
- [ ] Le test échoue si un moteur de `domain/` importe `node:fs` ou lit `process.env`.
- [ ] Le nom du test contient `CASE_ARCH_06`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

