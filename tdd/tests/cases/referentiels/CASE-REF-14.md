# CASE-REF-14 — Premier import valide, compte rendu exact, doublons intra-fichier et non-suppression V1 (REQ-032)

**Spécification :** `SPEC-REF-04`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin que le chargement des référentiels via le service/CLI d'import (`import-referentials.cli.ts` / `referential-import.service.ts`) reste fiable et auditable, un import initial sur `db-test` vide doit insérer exactement les éléments valides (sentiers, spots, points d'eau, parcours pilotes), refuser les doublons d'identifiant dans un même fichier (`cas limite 4`) sans bloquer le reste ni supprimer automatiquement un élément absent d'un fichier ultérieur (`cas limites 6 et 13`), et produire un compte rendu chiffré exact (`ajoutés`, `mis à jour`, `refusés`).

## Cas

```gherkin
Étant donné une base "db-test" dont les tables référentielles sont vides
Et un fichier d'import contenant 3 sentiers valides (dont 1 doublon d'identifiant répété 2 fois en plus : S_DUP), 2 spots valides, 2 points d'eau valides et 1 parcours pilote valide
Quand le service/CLI d'import est exécuté
Alors les 3 sentiers, 2 spots, 2 points d'eau et 1 parcours pilote valides sont insérés en base
Et les 2 occurrences du doublon S_DUP sont refusées avec motif "doublon" (cas limite 4)
Et le compte rendu indique exactement : 8 ajoutés, 0 mis à jour, 2 refusés
Et lors d'un import ultérieur ne citant que 2 des 3 sentiers, le 3e sentier absent du fichier n'est pas supprimé en base et est signalé dans le compte rendu (cas limites 6 et 13)
```

## Données

| Lot d'import | Contenu | État `db-test` avant |
|---|---|---|
| Lot 1 (initial) | `3` sentiers valides (`S1`, `S2`, `S3`), `2` occurrences en doublon (`S_DUP`, `S_DUP`), `2` spots (`SP1`, `SP2`), `2` points d'eau (`PE1`, `PE2`), `1` parcours pilote (`P_ROCHE_ECRITE` composé de `S1`) | Vide |
| Lot 2 (absent du fichier) | `S1`, `S2` seuls (`S3` omis du fichier ; `SP1`, `SP2`, `PE1`, `PE2` omis) | Contient `S1`, `S2`, `S3`, `SP1`, `SP2`, `PE1`, `PE2`, `P_ROCHE_ECRITE` |

## Résultat attendu, calculé à la main

| Grandeur | Lot 1 | Lot 2 |
|---|---|---|
| Compteurs du compte rendu | `ajoutes = 8`, `misAJour = 0`, `refuses = 2` | `ajoutes = 0`, `misAJour = 2`, `absentsDuFichier = ["S3", ...]` (aucune suppression) |
| Refus détaillés | `2` lignes `S_DUP` (motif `"doublon"`), `0` ligne `S_DUP` en base | `0` suppression automatique en `db-test` (`S3` toujours présent) |

## Ce que ce cas ne vérifie pas

- La mise à jour d'attributs sur un élément existant → `CASE-REF-15` ;
- La conservation des forçages `R-08` et alertes `R-11` lors du réimport → `CASE-REF-17` ;
- Les rejets de validation géométrique ou de champs → `CASE-REF-16`, `CASE-REF-19` à `23`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_14_premier_import_compte_rendu_doublons_et_non_suppression`
**Fichier :** `server/tests/tests-integration/ref/case-ref-14.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'insertion complète et le compte rendu exact (`ajoutes`, `misAJour`, `refuses`) sur `db-test`.
- [ ] Le test vérifie `cas limite 4` (refus des deux occurrences d'un doublon intra-fichier) et `cas limites 6 et 13` (non-suppression d'un élément omis).
- [ ] Le nom du test contient `CASE_REF_14`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

