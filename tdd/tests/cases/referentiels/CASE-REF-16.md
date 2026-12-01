# CASE-REF-16 — Refus des éléments incomplets ou hors La Réunion (PostGIS) sans bloquer les valides (Contrainte 4)

**Spécification :** `SPEC-REF-04`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-002`, `ADR-005`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin qu'aucun élément inutilisable ou étranger au territoire de La Réunion (Contrainte 4) ne pollue les référentiels tout en permettant de charger les données saines d'un même lot, l'import doit refuser individuellement avec motif explicite tout élément dépourvu d'un champ obligatoire selon sa nature (`cas limite 1`) ou situé hors du contour polygonal PostGIS de La Réunion (`cas limite 2`), tout en insérant normalement les éléments valides du fichier.

## Cas

```gherkin
Étant donné la base de test "db-test" (PostGIS actif avec polygone de référence de La Réunion)
Et un fichier d'import mixte contenant :
  - 1 sentier valide + 1 spot valide + 1 point d'eau valide à La Réunion (dont le point d'eau sans nom, facultatif)
  - 1 sentier sans cotation officielle (cas limite 1)
  - 1 sentier sans tracé (cas limite 1)
  - 1 spot sans position précise (cas limite 1)
  - 1 point d'eau sans position (cas limite 1)
  - 1 spot à l'Île Maurice et 1 sentier dont un sommet du tracé sort du contour de La Réunion (cas limite 2, Contrainte 4)
Quand l'import est exécuté
Alors les 3 éléments valides (sentier, spot, point d'eau sans nom) sont ajoutés en "db-test"
Et les 6 éléments invalides sont refusés individuellement chacun avec son motif explicite dans le compte rendu
Et aucun élément hors La Réunion ou incomplet n'existe en base
```

## Données

| Élément du fichier | Anomalie | Issue attendue |
|---|---|---|
| `S_OK`, `SP_OK`, `PE_OK` (`nom = null`, rattaché à `S_OK`) | Aucune | Ajoutés (`3`) |
| `S_SANS_COTATION` (`cotation = null`) | Champ obligatoire sentier absent (`cas limite 1`) | Refusé (`cotation officielle manquante`) |
| `S_SANS_TRACE` (`trace = null`) | Tracé absent (`cas limite 1`) | Refusé |
| `SP_SANS_POS` (`position = null`) | Position spot absente (`cas limite 1`) | Refusé |
| `PE_SANS_POS` (`position = null`) | Position point d'eau absente (`cas limite 1`) | Refusé |
| `SP_MAURICE` `(-20.16, 57.50)` | Hors contour PostGIS La Réunion (`cas limite 2`) | Refusé (hors La Réunion) |
| `S_HORS_CONTOUR` (tracé dépassant en mer / hors contour) | Hors contour PostGIS La Réunion (`cas limite 2`) | Refusé (hors La Réunion) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| `ajoutes` / `refuses` | `3` / `6` |
| Présence en `db-test` | Uniquement `S_OK`, `SP_OK`, `PE_OK` (`0` élément invalide inséré) |
| Motifs du compte rendu | `6` motifs distincts précisant l'identifiant et la cause (`cotation manquante`, `hors La Réunion`, etc.) |

## Ce que ce cas ne vérifie pas

- Le refus spécifique d'un sentier sans altitude sur une partie du tracé → `CASE-REF-20` ;
- Le refus d'un fichier globalement illisible ou vide → `CASE-REF-18` ;
- Le filet défensif côté affichage si un sentier en base était néanmoins sans cotation (« cotation non renseignée ») → `CASE-TRAIL-25` (`SPEC-TRAIL-06` cas limite 1).

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_16_refus_elements_incomplets_ou_hors_la_reunion_sans_bloquer_valides`
**Fichier :** `server/tests/tests-integration/ref/case-ref-16.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie tous les champs obligatoires manquants par type (`cas limite 1`, tout en acceptant `nom = null` sur point d'eau et `commune = null` sur spot).
- [ ] Le test exerce le contrôle spatial PostGIS sur le contour de La Réunion (`cas limite 2`, `ADR-002`/`ADR-011` pt 14).
- [ ] Le test vérifie que les éléments valides du même fichier sont bien enregistrés.
- [ ] Le nom du test contient `CASE_REF_16`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

