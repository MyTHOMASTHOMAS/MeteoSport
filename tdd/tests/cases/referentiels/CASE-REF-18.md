# CASE-REF-18 — Fichier d'import illisible ou vide : refus total et référentiel inchangé (cas limite 7)

**Spécification :** `SPEC-REF-04`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin qu'un fichier corrompu, tronqué, mal encodé ou vide ne provoque ni suppression partielle ni corruption des tables, l'exécution de l'import sur un fichier illisible ou vide (`cas limite 7`) doit échouer en entier avant toute écriture (ou par rollback transactionnel intégral) et laisser le contenu existant de `db-test` rigoureusement identique.

## Cas

```gherkin
Étant donné la base de test "db-test" pré-peuplée avec 2 sentiers (S1, S2), 1 spot (SP1) et 1 point d'eau (PE1)
Quand l'import est lancé successivement sur :
  1) un fichier syntaxiquement corrompu / JSON-GeoJSON invalide / illisible
  2) un fichier complètement vide (0 octet ou tableau vide sans contenu exploitable)
Alors les deux imports sont refusés en entier avec un compte rendu d'échec explicite
Et l'état complet des tables sentiers, spots, points d'eau, critères et alias en "db-test" reste strictement inchangé
```

## Données

| Élément | Valeur |
|---|---|
| État initial `db-test` | `S1`, `S2`, `SP1`, `PE1` |
| Entrées défectueuses | 1) `{ "sentiers": [ { invalide ` (syntaxe tronquée / illisible) ; 2) fichier vide `""` |

## Résultat attendu, calculé à la main

| Grandeur | Après import illisible | Après import vide |
|---|---|---|
| Statut d'import | Refusé en entier (erreur explicite) | Refusé en entier |
| Contenu `db-test` | Identique à l'état initial (`S1`, `S2`, `SP1`, `PE1` intacts) | Identique à l'état initial (`0` ligne ajoutée/modifiée/supprimée) |

## Ce que ce cas ne vérifie pas

- Le rejet partiel d'un seul élément invalide au sein d'un fichier lisible → `CASE-REF-16` ;
- L'initialisation à vide → `CASE-REF-14`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_18_fichier_import_illisible_ou_vide_laisse_referentiel_inchange`
**Fichier :** `server/tests/tests-integration/ref/case-ref-18.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie le fichier corrompu/illisible et le fichier vide (`cas limite 7`).
- [ ] Le test vérifie l'invariance exacte du contenu préalable de `db-test`.
- [ ] Le nom du test contient `CASE_REF_18`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

