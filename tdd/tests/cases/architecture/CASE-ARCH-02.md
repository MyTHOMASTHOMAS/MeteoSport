# CASE-ARCH-02 — Micro-DAG de shared/src/ (constants ≺ schemas ≺ types ≺ utils) et absence d'import Node.js ou navigateur

**Spécification :** `SPEC-ARCH-01`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-001`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

Le workspace partagé `shared/src/` (40 modules `SHD-*`) constitue le socle isomorphe commun au client React 19 et au serveur Express 5, avec les schémas `Zod` comme source unique de vérité des contrats. Sans ordre topologique unilatéral (`constants ≺ schemas ≺ types ≺ utils`) ni isolement vis-à-vis de Node.js et du DOM navigateur, les types dérivés créent des cycles avec les constantes/schémas ou le code partagé cesse de compiler dans l'un des deux environnements.

## Cas

```gherkin
Étant donné les fichiers situés sous "shared/src/" (constants/, schemas/, types/, utils/)
Quand on analyse leurs imports internes et leurs dépendances externes
Alors "constants/" n'importe aucun autre dossier de "shared/src/"
Et "schemas/" n'importe que depuis "constants/" (et "zod")
Et "types/" n'importe que depuis "constants/" et "schemas/" (en "import type" uniquement)
Et "utils/" n'importe que depuis "constants/", "schemas/" et "types/"
Et aucun fichier de "shared/src/" n'importe de module natif Node.js ni d'API DOM/navigateur ("window", "document", "localStorage")
```

## Données

| Élément | Valeur |
|---|---:|
| Répertoire cible | `shared/src/` (`40` modules `SHD-CST`, `SHD-SCH`, `SHD-TYP`, `SHD-UTL`) |
| Ordre topologique interne | `constants/` (N0) ≺ `schemas/` (N1) ≺ `types/` (N2) ≺ `utils/` (N3) |
| Dépendances externes autorisées | `zod` (et utilitaires isomorphes purs sans I/O) |
| Dépendances interdites | Tout module Node.js (`node:*` / nu), toute API DOM/navigateur, `web/`, `server/` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Arêtes ascendantes ou cycliques dans `shared/src/` | `0` | Vérification niveau source `>` niveau cible pour chaque import interne |
| Imports Node.js ou navigateur dans `shared/src/` | `0` | Inspection AST des déclarations d'import et globaux DOM/I/O |

## Ce que ce cas ne vérifie pas

- L'isolation macro entre workspaces → `CASE-ARCH-01` ;
- La pureté syntaxique de `shared/src/types/` (`import type`) → `CASE-ARCH-05` ;
- La liste exhaustive des modules Node.js I/O interdits dans `domain/` et `shared/` → `CASE-ARCH-06`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_02_shared_micro_dag_and_isomorphism`
**Fichier :** `shared/tests/tests-unitaires/arch/case-arch-02.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'ordre topologique `constants ≺ schemas ≺ types ≺ utils` sur tout `shared/src/`.
- [ ] Le test vérifie qu'aucun cycle intra-couche n'existe dans `shared/src/`.
- [ ] Le test vérifie l'absence de tout import natif Node.js ou navigateur dans `shared/src/`.
- [ ] Le test échoue si `schemas/` importe `utils/` ou si `constants/` importe `schemas/`.
- [ ] Le nom du test contient `CASE_ARCH_02`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

