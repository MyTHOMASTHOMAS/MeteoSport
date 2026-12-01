# CASE-ARCH-03 — Micro-DAG de web/src/ (N0 à N10), isolation libs/ vs config/ et api/ vs stores/, zéro JSX en N0–N5 et autonomie des pages

**Spécification :** `SPEC-ARCH-01`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-001`, `ADR-006`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

L'architecture frontend React 19 (`web/src/`, 141 modules `WEB-*`) repose sur une hiérarchie stricte à 11 niveaux (`N0` à `N10`) afin d'éviter le couplage direct des composants unitaires (`ui/`) aux appels réseau (`api/`/`libs/`) ou aux stores, d'empêcher les cycles `api/ ↔ stores/` et `libs/ ↔ config/`, de garder `N0–N5` exempts de JSX et d'assurer l'autonomie complète des écrans de `pages/`.

## Cas

```gherkin
Étant donné l'ensemble des fichiers TypeScript et TSX situés sous "web/src/"
Quand on analyse la matrice des imports et la présence de syntaxe JSX
Alors aucune dépendance ascendante ni aucun cycle n'existe entre les niveaux N0 à N10
Et "web/src/libs/" et "web/src/config/" n'ont aucun import mutuel et ne sont réunis que par "services/" (et "app/")
Et "web/src/api/" et "web/src/stores/" n'ont aucun import mutuel
Et aucun fichier des couches N0 à N5 (constants, types, utils, libs, config, services, api, stores, hooks) ne contient ou n'importe de JSX
Et aucun composant de "components/ui/" (N6) n'importe "libs/", "config/", "services/", "api/", "stores/", "hooks/" (N5) ou N7–N10
Et aucune page de "web/src/pages/" (N9) n'importe une autre page
Et "web/src/app/" (N10) n'est importé par aucun autre dossier de "web/src/"
Et aucun fichier de "web/src/" n'importe un module natif Node.js (avec ou sans préfixe "node:" ni sous-chemin)
```

## Données

| Élément | Valeur |
|---|---:|
| Répertoire cible | `web/src/` (`141` modules `WEB-*`) |
| Hiérarchie `N0`–`N10` | `(constants ∥ types) ≺ utils ≺ (libs ∥ config) ≺ services ≺ (api ∥ stores) ≺ hooks ≺ components/ui ≺ components/features ≺ layouts ≺ pages ≺ app` |
| Sous-couches `components/features/` | `(alerts ∥ meteo ∥ calc ∥ app-shell) ≺ (trail ∥ peche) ≺ (comp ∥ gpx)` ; `auth/`, `profile/`, `admin/` → `ui/` et `alerts/` |
| Modules Node.js interdits | Tout import `node:*` ou nu (`fs`, `path`, `http`, `https`, `crypto`, `child_process`, `os`, `stream`, `buffer`, `url`, `util`, `events`, `net`, `tls`, `zlib`, `worker_threads`, …) |
| Exceptions déclarées | Hooks natifs React dans `components/ui/` ; `react-leaflet` dans `components/features/` (`signature.md` §4.3/§5) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Violations de matrice `N0..N10` | `0` | Contrôle de chaque arête d'import contre les règles d'admissibilité |
| Fichiers `N0–N5` contenant du JSX | `0` | Scan extension `.tsx` / nœuds AST `JsxElement` hors `N6..N10` |
| Imports croisés entre `pages/` | `0` | Contrôle des imports intra-couche dans `web/src/pages/` |
| Imports natifs Node.js sous `web/src/` | `0` | Scan AST des déclarations d'import (préfixe `node:` et modules système nus) |

## Ce que ce cas ne vérifie pas

- La pureté des fichiers `web/src/types/` → `CASE-ARCH-05` ;
- Le cantonnement de `fetch`, `import.meta.env` et du stockage navigateur dans `web/src/libs/` → `CASE-ARCH-12` ;
- Le monopole des I/O Node.js côté serveur dans `server/src/libs/` → `CASE-ARCH-09`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_03_web_micro_dag_layers_and_jsx_isolation`
**Fichier :** `web/tests/tests-unitaires/arch/case-arch-03.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'ordre topologique complet `N0..N10` de `web/src/` ainsi que les sous-couches de `components/features/`.
- [ ] Le test contrôle l'isolation mutuelle `libs/ ↔ config/`, `api/ ↔ stores/` et l'absence de dépendance croisée entre `pages/`.
- [ ] Le test vérifie l'absence totale de JSX dans `N0..N5` et l'interdiction d'import de `hooks/`/`N2–N5` depuis `components/ui/`.
- [ ] Le test vérifie l'absence absolue d'import natif Node.js sous `web/src/`.
- [ ] Le test échoue si une violation de couche (ex. `components/ui/` importe `api/` ou `hooks/`) ou un import Node.js est introduit.
- [ ] Le nom du test contient `CASE_ARCH_03`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

