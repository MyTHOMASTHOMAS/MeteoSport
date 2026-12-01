# CASE-ARCH-08 — Pureté comportementale et déterminisme synchrone des moteurs de server/src/domain/

**Spécification :** `SPEC-ARCH-02`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-008`, `ADR-010`, `ADR-011`

## Ce que ce cas protège

Chaque moteur métier de `server/src/domain/` (`calc`, `trail`, `peche`, `comp`, `gpx`) doit pouvoir s'exécuter de manière purement unitaire et synchrone sans base de données PostGIS, sans serveur HTTP Express et sans état global partagé (pas de cache mémoire `Map` mutable au niveau module). À contexte, instant `now` et paramètres identiques, deux exécutions consécutives — même espacées dans le temps ou avec des collections d'entrée réordonnées — doivent produire exactement le même résultat.

## Cas

```gherkin
Étant donné les points d'entrée publics obligatoires des moteurs de "server/src/domain/"
Quand on les invoque de façon synchrone sans base de données ni serveur HTTP avec des entrées, paramètres et un instant "now" fixés
Alors aucune variable globale mutable ni aucun cache persistant inter-appels n'altère l'état de sortie
Et deux appels successifs sur les mêmes entrées retournent des structures et traces strictement égales
```

## Données

| Élément | Valeur |
|---|---:|
| Contrôle AST (couverture totale) | Tous les modules sous `server/src/domain/` : `0` `let` / `var` muté, `0` `Map`/`Set`/`Array`/`objet` muté au niveau module |
| Échantillon d'exécution **obligatoire** (minimum) | Exports publics via `index.ts` de `calc/` (`SRV-DOM-038`), `trail/` (`SRV-DOM-049`), `peche/` (`SRV-DOM-053`), `comp/` (`SRV-DOM-060`), `gpx/` (`SRV-DOM-029`) |
| Moteurs représentatifs à invoquer (au moins 1 export exécutable par `index.ts`) | `verdict.engine` / `travel-time.engine` ; `constrained-path.engine` / `advised-route.engine` ; `spot-scoring.engine` ; `comparator.engine` ; `track-simplification.engine` / `gpx-document.engine` |
| Jeu d'entrée | Fixture figée locale (pas de `db-test`, pas de réseau) ; `now` injecté constant ; 2e appel après permutation stable des collections d'entrée quand applicable |
| Prérequis d'exécution | Aucun conteneur Docker, aucune base `db-test`, aucun appel réseau |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| État global mutable de module dans `domain/` | `0` | Scan AST des variables de portée module mutées |
| Écart entre appel 1 et appel 2 (mêmes entrées) pour chaque export obligatoire | `0 (deepStrictEqual)` | Comparaison profonde des sorties (résultat + trace) |

## Ce que ce cas ne vérifie pas

- Les formules métier précises des jeux de référence → `CASE-CALC-*`, `CASE-TRAIL-*`, `CASE-PECHE-*`, `CASE-COMP-*`, `CASE-GPX-*` ;
- L'immutabilité des objets reçus en entrée (`Object.freeze`) → `CASE-ARCH-27`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_08_domain_synchronous_purity_and_reproducibility`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-08.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'absence d'état global mutable de module dans **tout** `server/src/domain/` (AST).
- [ ] Le test exécute de façon synchrone (sans BDD ni serveur) **au minimum** un export public de chaque `index.ts` `calc/`, `trail/`, `peche/`, `comp/`, `gpx/` et vérifie `deepStrictEqual` entre deux appels successifs.
- [ ] Le test échoue si un moteur introduit un cache global `Map` qui altère le second appel, ou si l'échantillon obligatoire est incomplet.
- [ ] Le nom du test contient `CASE_ARCH_08`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*
