# CASE-ARCH-04 — Micro-DAG de server/src/ (N0 à N6), isolation domain/ ∥ libs/ ∥ config/ et étanchéité des contrôleurs et middlewares

**Spécification :** `SPEC-ARCH-01`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-001`, `ADR-008`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

L'architecture backend Express 5 (`server/src/`, 190 modules `SRV-*`) impose une séparation stricte en 7 niveaux (`N0` à `N6`). Les moteurs purs (`domain/`), connecteurs I/O (`libs/`) et schémas de configuration (`config/`) doivent rester strictement isolés en parallèle en `N2`, n'être réunis que par `services/` (`N3`) et le Composition Root (`N6`), tandis que la couche HTTP (`controllers/`, `middlewares/`, `routes/`) ne doit jamais contourner `services/`.

## Cas

```gherkin
Étant donné l'ensemble des fichiers situés sous "server/src/"
Quand on inspecte toutes les arêtes d'import internes (inter-couches et intra-couches)
Alors l'ordre topologique N0 à N6 est strictement respecté sans cycle
Et "domain/", "libs/" et "config/" (N2) n'ont aucun import mutuel
Et seul "services/" (N3) — et le Composition Root N6 — réunit "domain/", "libs/" et "config/"
Et "controllers/", "middlewares/" (N4) et "routes/" (N5) n'importent jamais "domain/", "libs/" ou "config/"
Et "server/src/index.ts" n'est importé par aucun autre fichier applicatif
Et les sous-couches internes de "domain/" et "services/" respectent leurs ordres topologiques sans cycle
```

## Données

| Élément | Valeur |
|---|---:|
| Répertoire cible | `server/src/` (`190` modules `SRV-*`) |
| Hiérarchie `N0`–`N6` | `types ≺ utils ≺ (domain ∥ libs ∥ config) ≺ services ≺ (controllers ∥ middlewares) ≺ routes ≺ index.ts` |
| Ordre interne `domain/` | `(geo ∥ rules) ≺ (meteo ∥ referential ∥ auth ∥ admin ∥ gpx) ≺ calc ≺ (trail ∥ peche) ≺ (explanation ∥ comp)` (via `index.ts`) |
| Exception documentée `N6` | `server/src/routes/app.routes.ts` (`creerApplication`) importé uniquement par `server/src/index.ts` et `server/tests/` (`ADR-011` point 2) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Imports interdits depuis `N4`/`N5` vers `N2` | `0` | Contrôle des arêtes sortantes de `controllers/`, `middlewares/`, `routes/` |
| Imports mutuels entre `domain/`, `libs/`, `config/` | `0` | Contrôle des arêtes entre les trois couches `N2` |
| Imports entrants vers `server/src/index.ts` | `0` | Scan global des cibles d'import dans `server/src/` |

## Ce que ce cas ne vérifie pas

- La pureté zéro-I/O interne de `server/src/domain/` → `CASE-ARCH-06`, `CASE-ARCH-07` ;
- Le monopole des I/O dans `server/src/libs/` → `CASE-ARCH-09`, `CASE-ARCH-10` ;
- Le comportement d'arrêt gracieux du Composition Root → `CASE-ARCH-14`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_04_server_micro_dag_and_controller_isolation`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-04.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la matrice `N0..N6` de `server/src/` et les ordres topologiques internes de `domain/` et `services/`.
- [ ] Le test vérifie l'isolation mutuelle de `domain/`, `libs/` et `config/` et l'étanchéité de `controllers/`, `middlewares/` et `routes/`.
- [ ] Le test vérifie qu'aucun fichier de `server/src/` n'importe `server/src/index.ts`.
- [ ] Le test échoue si un contrôleur importe directement `domain/` ou `libs/` sans passer par `services/`.
- [ ] Le nom du test contient `CASE_ARCH_04`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

