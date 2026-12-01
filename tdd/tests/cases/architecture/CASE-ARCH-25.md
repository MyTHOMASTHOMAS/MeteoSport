# CASE-ARCH-25 — Arité maximale des fonctions et méthodes bornée à ≤ 4 paramètres positionnels

**Spécification :** `SPEC-ARCH-07`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-001`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

Limiter le nombre de paramètres positionnels à `≤ 4` évite les inversions silencieuses d'arguments lors des appels (notamment sur les moteurs `calc/`, `trail/` ou les services) tout en supportant nativement les middlewares d'erreur Express 5 `(err, req, res, next)` à 4 paramètres et les callbacks standard. Au-delà de 4 paramètres (et pour tous les composants React via leur objet `props`), les entrées doivent être regroupées dans un objet d'options typé.

## Cas

```gherkin
Étant donné l'ensemble des fonctions et méthodes déclarées dans "shared/src/", "web/src/" et "server/src/"
Quand on inspecte le nombre de paramètres positionnels dans chaque signature
Alors aucune fonction ou méthode ne déclare plus de 4 paramètres positionnels
Et les middlewares d'erreur Express 5 à 4 paramètres "(err, req, res, next)" sont acceptés
```

## Données

| Élément | Valeur |
|---|---:|
| Périmètre analysé | `shared/src/`, `web/src/`, `server/src/` (`.ts` et `.tsx`) |
| Seuil d'arité | `≤ 4` paramètres positionnels (non exemptable) |
| Cas Express 5 couvert | Middleware d'erreur à `4` paramètres `(err, req, res, next)` |
| Alternative obligatoire si `> 4` | Passage par objet d'options typé (ou objet unique `props` React) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fonctions déclarant `>= 5` paramètres positionnels | `0` | Comptage `node.parameters.length` dans l'AST TypeScript |

## Ce que ce cas ne vérifie pas

- La taille des fonctions → `CASE-ARCH-24` ;
- L'annotation ou l'inférence des types de retour → `CASE-ARCH-28`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_25_function_arity_max_4`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-25.test.ts`

## Revue du test automatisé

- [ ] Le test compte `parameters.length` pour chaque fonction, méthode et fonction fléchée des 3 workspaces.
- [ ] Le test accepte une arité de `4` (notamment `(err, req, res, next)`) et échoue dès `5` paramètres positionnels.
- [ ] Le nom du test contient `CASE_ARCH_25`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

