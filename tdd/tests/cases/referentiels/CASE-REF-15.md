# CASE-REF-15 — Réimport mettant à jour un élément existant sans doublon (REQ-032)

**Spécification :** `SPEC-REF-04`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin que les mises à jour périodiques des référentiels corrigent les données (cotation, nom, position, tracé) sans jamais dupliquer les entités ni casser les identifiants internes référencés par les favoris, alertes ou forçages, le réimport d'un élément déjà présent en `db-test` doit effectuer une mise à jour en place (`UPSERT` par `id`), maintenir strictement la cardinalité en base et incrémenter le compteur « mis à jour ».

## Cas

```gherkin
Étant donné le sentier "roche-ecrite" (cotation "T2"), le spot "boucan" et le point d'eau "pe-col" déjà présents en "db-test"
Quand un nouvel import contient ces trois mêmes identifiants avec une cotation corrigée ("T3"), un nouveau nom pour le spot et une position mise à jour pour le point d'eau
Alors aucun doublon n'est créé en base (1 seul sentier, 1 seul spot, 1 seul point d'eau pour ces identifiants)
Et les nouvelles valeurs ("T3", nouveau nom, nouvelle position) sont effectives en base
Et le compte rendu indique 0 ajouté, 3 mis à jour, 0 refusé
```

## Données

| Élément | État avant réimport (`db-test`) | Contenu du fichier de réimport |
|---|---|---|
| Sentier `roche-ecrite` | `cotationOfficielle = "T2"`, `nom = "Roche Écrite"` | `cotationOfficielle = "T3"`, `nom = "Roche Écrite"` |
| Spot `boucan` | `nom = "Boucan"`, `commune = null` | `nom = "Boucan Canot"`, `commune = "Saint-Paul"` |
| Point d'eau `pe-col` | `(-21.050, 55.430)` | `(-21.051, 55.431)` (dans le rayon autorisé) |

## Résultat attendu, calculé à la main

| Vérification | Valeur attendue |
|---|---|
| `COUNT(*)` en base pour `roche-ecrite`, `boucan`, `pe-col` | `1` chacun (`0` doublon) |
| Valeurs lues après import | `cotationOfficielle = "T3"`, `spot.nom = "Boucan Canot"`, `commune = "Saint-Paul"`, `(-21.051, 55.431)` |
| Compte rendu | `ajoutes = 0`, `misAJour = 3`, `refuses = 0` |

## Ce que ce cas ne vérifie pas

- La préservation spécifique d'un forçage administrateur `R-08` ou d'alertes `R-11` pendant cette mise à jour → `CASE-REF-17` ;
- Les conflits d'alias lors d'un réimport → `CASE-REF-22`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_15_reimport_mise_a_jour_en_place_sans_doublon`
**Fichier :** `server/tests/tests-integration/ref/case-ref-15.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la mise à jour en place sur sentier, spot et point d'eau avec conservation d'un seul enregistrement par identifiant.
- [ ] Le test vérifie le compteur `misAJour = 3` dans le compte rendu.
- [ ] Le nom du test contient `CASE_REF_15`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

