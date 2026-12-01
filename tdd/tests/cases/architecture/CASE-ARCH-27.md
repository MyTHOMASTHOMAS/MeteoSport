# CASE-ARCH-27 — Immutabilité stricte des entrées dans domain/ et shared/utils/ (readonly + Object.freeze récursif)

**Spécification :** `SPEC-ARCH-08`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-008`, `ADR-011` (point 2 bis), `ADR-012`

## Ce que ce cas protège

Selon `SPEC-ARCH-08` (et `ADR-011` point 2 bis ayant tranché `ARB-ADR-011-01`), aucune fonction métier ou utilitaire ne doit muter *in-place* les objets ou tableaux reçus en paramètre (ex. `trails.sort(...)` ou `items.push(...)`), afin d'éviter la corruption des données partagées entre plusieurs calculs (ex. trajet choisi vs trajet conseillé vs comparateur). Toute transformation doit retourner une nouvelle structure (`[...trails].sort(...)`, `toSorted`, clonage), vérifiée à la fois statiquement par `readonly` et dynamiquement par `Object.freeze` récursif dans les tests unitaires.

## Cas

```gherkin
Étant donné les fonctions publiques obligatoires de "server/src/domain/" et "shared/src/utils/"
Quand on inspecte leurs signatures publiques pour "readonly" et qu'on les exécute en tests unitaires avec des arguments gelés récursivement via "Object.freeze"
Alors aucune mutation in-place ni réassignation d'entrée n'est exécutée (aucune TypeError de mode strict levée sur les objets gelés)
Et chaque transformation retourne une nouvelle structure distincte tout en laissant les objets et tableaux d'entrée inchangés
```

## Données

| Élément | Valeur |
|---|---:|
| Contrôle AST (couverture totale) | Toutes les fonctions/méthodes exportées sous `server/src/domain/` et `shared/src/utils/` : signatures `readonly` / `ReadonlyArray<T>` + absence de mutation/réassignation directe des paramètres |
| Échantillon `deepFreeze` **obligatoire** — `shared/src/utils/` (`4 / 4`) | `SHD-UTL-001` `datetime.utils.ts` ; `SHD-UTL-002` `display-rounding.utils.ts` ; `SHD-UTL-003` `geo-distance.utils.ts` ; `SHD-UTL-004` `schema-parse.utils.ts` |
| Échantillon `deepFreeze` **obligatoire** — `domain/` (minimum) | `track-simplification.engine` (`SRV-DOM-027`) ; `constrained-path.engine` (`SRV-DOM-042`) ; `advised-route.engine` (`SRV-DOM-048`) ; `spot-scoring.engine` (`SRV-DOM-052`) ; `comparator.engine` (`SRV-DOM-059`) ; `water-points.engine` (`SRV-DOM-036`) ; `equipment.engine` (`SRV-DOM-035`) |
| Opérations prohibées sur arguments | `.sort()`, `.reverse()`, `.push()`, `.pop()`, `.splice()`, `.fill()`, `.copyWithin()`, affectation directe `arg.prop = ...` |
| Mécanisme retenu (`ADR-011` pt 2 bis) | `readonly` / `ReadonlyArray<T>` sur les contrats + `deepFreeze(Object.freeze)` sur les entrées de test |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Mutations *in-place* sur entrées gelées (échantillon obligatoire) | `0` | Exécution sur entrées `deepFreeze` ; aucune `TypeError` ; références d'entrée inchangées |
| Violations AST de mutation/réassignation de paramètres | `0` | Scan AST sur `domain/` + `shared/src/utils/` |

## Ce que ce cas ne vérifie pas

- Le déterminisme temporel ou l'absence d'état global dans `domain/` → `CASE-ARCH-07`, `CASE-ARCH-08` ;
- La reproductibilité sur collections réordonnées des jeux de référence → `CASE-CALC-*`, `CASE-TRAIL-*`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_27_domain_and_utils_inputs_immutability`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-27.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'absence statique de mutations/réassignations directes sur les paramètres dans **tout** `server/src/domain/` et `shared/src/utils/`.
- [ ] Le test applique `deepFreeze` aux **4 utils partagés** et aux **7 moteurs domain obligatoires**, vérifie qu'aucune mutation n'est levée et qu'une nouvelle référence est retournée quand une transformation a lieu.
- [ ] Le test échoue si l'échantillon obligatoire est incomplet.
- [ ] Le nom du test contient `CASE_ARCH_27`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*
