# CASE-ARCH-07 — Déterminisme syntaxique de server/src/domain/ (zéro Math.random, Date.now, new Date sans argument, ni client IA)

**Spécification :** `SPEC-ARCH-02`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`, `ADR-009`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

Les règles `R-05` et `REQ-107` exigent que tous les calculs physiologiques, d'équipement, de verdict, de routage et d'export GPX soient 100 % déterministes sans recours à l'IA, au hasard ou à l'heure système implicite. Si un moteur appelle `Date.now()`, `new Date()` sans argument ou `Math.random()`, l'erreur passe inaperçue lors d'un test exécuté avec horloge fixe, puis fausse les résultats en production.

## Cas

```gherkin
Étant donné l'ensemble des fichiers situés sous "server/src/domain/"
Quand on analyse leur AST
Alors aucune invocation de "Math.random()" n'apparaît
Et aucun appel à "Date.now()" ou "new Date()" sans argument n'est présent ("new Date(valeur)" pour lire une date passée en entrée reste permis)
Et aucun module ni client d'IA ("ADR-009", adaptateur Ollama) n'est importé dans "server/src/domain/"
```

## Données

| Élément | Valeur |
|---|---:|
| Répertoire cible | `server/src/domain/` (`60` modules `SRV-DOM`) |
| Appels bannis | `Math.random()`, `Date.now()`, `new Date()` (avec `arguments.length === 0`) |
| Cas autorisé | `new Date(horodatage)` (construction à partir d'une valeur explicite) |
| Imports IA bannis | Tout adaptateur/client Ollama (`ADR-009`, cantonné à `libs/` + `services/`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Appels `Math.random()` / `Date.now()` / `new Date()` vide | `0` | Scan AST des `CallExpression` et `NewExpression` |
| Imports de module IA dans `domain/` | `0` | Scan AST des imports |

## Ce que ce cas ne vérifie pas

- La pureté zéro-I/O dans `domain/` et `shared/` → `CASE-ARCH-06` ;
- La reproductibilité comportementale des moteurs sur entrées identiques → `CASE-ARCH-08` ;
- L'absence d'horloge implicite hors `Horloge` dans le reste de `server/src/` → règle ESLint `ADR-012` point 6.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_07_domain_syntactic_determinism_no_clock_random_ai`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-07.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'AST de tous les modules sous `server/src/domain/`.
- [ ] Le test rejette `Math.random()`, `Date.now()` et `new Date()` sans argument tout en acceptant `new Date(valeur)`.
- [ ] Le test vérifie l'absence d'import vers le connecteur/service IA (`ADR-009`).
- [ ] Le test échoue si un `new Date()` sans argument ou `Math.random()` est ajouté dans `domain/`.
- [ ] Le nom du test contient `CASE_ARCH_07`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

