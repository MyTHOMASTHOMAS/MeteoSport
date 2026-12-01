# CASE-ARCH-01 — Acyclicité stricte du graphe global de dépendances du monorepo et ordre macro shared ≺ (web ∥ server)

**Spécification :** `SPEC-ARCH-01`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-001`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

Le monorepo MeteoSport est organisé en trois workspaces (`shared/`, `web/`, `server/`) reliés par un graphe de dépendances strictement acyclique (Étage 1 du Double DAG). Aucune dépendance cyclique directe ou transitive n'est tolérée, `shared/src/` ne doit jamais dépendre de `web/` ni de `server/`, et `web/src/` et `server/src/` ne doivent jamais s'importer mutuellement. À défaut, l'isolation de compilation, l'isomorphisme de `shared/` et le déploiement séparé des deux instances Docker (Nginx/React et Express 5/Node) sont rompus.

## Cas

```gherkin
Étant donné l'ensemble des fichiers sources TypeScript et TSX situés sous "shared/src/", "web/src/" et "server/src/" (371 modules cibles déclarés dans tdd/docs/signature/)
Quand on construit le graphe complet des importations statiques (et dynamiques) entre modules applicatifs
Alors le graphe global du monorepo est strictement acyclique (0 cycle direct ou transitif)
Et aucun fichier de "shared/src/" n'importe un module de "web/" ou de "server/"
Et aucun fichier de "web/src/" n'importe un module de "server/" ni inversement
```

## Données

| Élément | Valeur |
|---|---:|
| Workspaces analysés | `shared/src/` (40), `web/src/` (141), `server/src/` (190) |
| Total modules cibles (`signature.md`) | `371` modules `.ts`/`.tsx` |
| Ordre topologique macro | `shared` ≺ (`web` ∥ `server`) |
| Type d'analyse | Parcours AST / graphe de dépendances (API compilateur TypeScript) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Cycles directs ou transitifs (`A → … → A`) | `0` | Détection de cycles par DFS / tri topologique sur le graphe global |
| Imports `shared/` → (`web/` ou `server/`) | `0` | Filtrage des arêtes sortantes de `shared/src/` |
| Imports croisés `web/` ↔ `server/` | `0` | Filtrage des arêtes entre `web/src/` et `server/src/` |

## Ce que ce cas ne vérifie pas

- Le Micro-DAG interne de `shared/src/` → `CASE-ARCH-02` ;
- Le Micro-DAG interne de `web/src/` → `CASE-ARCH-03` ;
- Le Micro-DAG interne de `server/src/` → `CASE-ARCH-04` ;
- La pureté déclarative des dossiers `types/` → `CASE-ARCH-05`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_01_monorepo_dag_acyclic_and_macro_isolation`
**Fichier :** `server/tests/tests-unitaires/arch/case-arch-01.test.ts`

## Revue du test automatisé

- [ ] Le test parse les imports de tous les fichiers `.ts`/`.tsx` sous `shared/src/`, `web/src/` et `server/src/`.
- [ ] Le test vérifie l'absence absolue de cycle direct ou transitif sur le graphe global.
- [ ] Le test vérifie l'isolation stricte $\text{shared} \prec (\text{web} \parallel \text{server})$ sans import `web ↔ server` ni `shared → web/server`.
- [ ] Le test échoue si un cycle artificiel ou un import croisé `web ↔ server` est introduit.
- [ ] Le nom du test contient `CASE_ARCH_01`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

