# CASE-ARCH-11 — Cécité métier et de configuration des couches libs/ (server/ et web/)

**Spécification :** `SPEC-ARCH-03`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-001`, `ADR-005`, `ADR-006`, `ADR-010`

## Ce que ce cas protège

Les connecteurs techniques de `libs/` (`server/src/libs/` et `web/src/libs/`) doivent rester des adaptateurs aveugles au métier et aux déclarations statiques de configuration. Si un connecteur SQL, HTTP météo, mailer, XSD GPX ou stockage navigateur importe `domain/` ou `config/`, les règles métier fuient dans l'infrastructure et l'isolation `domain ∥ libs ∥ config` en niveau `N2` disparaît.

## Cas

```gherkin
Étant donné les fichiers situés dans "server/src/libs/" et "web/src/libs/"
Quand on inspecte l'ensemble de leurs importations
Alors aucun fichier de "server/src/libs/" n'importe depuis "server/src/domain/" ou "server/src/config/"
Et aucun fichier de "web/src/libs/" n'importe depuis "web/src/config/"
Et tous les réglages techniques nécessaires aux connecteurs sont reçus par paramètres/ports ("types/") depuis "services/"
```

## Données

| Élément | Valeur |
|---|---:|
| Répertoires sources | `server/src/libs/` (`28` modules), `web/src/libs/` |
| Cibles interdites côté `server` | `server/src/domain/`, `server/src/config/` (ainsi que `services/`, `controllers/`, `middlewares/`, `routes/`, `index.ts`) |
| Cibles interdites côté `web` | `web/src/config/` (ainsi que `N3`..`N10`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Imports `server/src/libs/` → (`domain/` ou `config/`) | `0` | Scan AST des clauses d'import dans `server/src/libs/` |
| Imports `web/src/libs/` → `web/src/config/` | `0` | Scan AST des clauses d'import dans `web/src/libs/` |

## Ce que ce cas ne vérifie pas

- Le monopole I/O de `server/src/libs/` → `CASE-ARCH-09` ;
- Le cantonnement des API navigateur dans `web/src/libs/` → `CASE-ARCH-12`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_11_libs_domain_and_config_blindness`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-11.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie qu'aucun module de `server/src/libs/` n'importe `server/src/domain/` ou `server/src/config/`.
- [ ] Le test vérifie qu'aucun module de `web/src/libs/` n'importe `web/src/config/`.
- [ ] Le test échoue si un adaptateur de `libs/` importe un schéma ou une règle de `domain/` ou `config/`.
- [ ] Le nom du test contient `CASE_ARCH_11`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

