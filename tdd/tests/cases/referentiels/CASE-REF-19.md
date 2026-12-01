# CASE-REF-19 — Refus d'un point d'eau sans sentier ou au-delà de la distance maximale du tracé (PostGIS)

**Spécification :** `SPEC-REF-04`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-003`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin que les points d'eau rattachés aux sentiers restent pertinents le long du parcours réel (`cas limite 8`), l'import doit contrôler en PostGIS (`ADR-002`, `ADR-011` point 14) et refuser avec motif : (1) tout point d'eau dépourvu de sentier de rattachement (ou visant un sentier inexistant) et (2) tout point d'eau situé à une distance géodésique supérieure au paramètre `distanceMaxPointEauMetres` du tracé de son sentier de rattachement (`SPEC-ARCH-05`). *(Hypothèse d'équipe hors CDC.)*

## Cas

```gherkin
Étant donné la base de test "db-test" (PostGIS actif) avec un sentier S1 et un paramètre distanceMaxPointEauMetres = 500 m
Et un fichier d'import contenant :
  - PE_PROCHE rattaché à S1 et situé à 180 m du tracé de S1 (<= 500 m)
  - PE_SANS_SENTIER avec sentierIds = [] (cas limite 8)
  - PE_SENTIER_ABSENT rattaché à "S_INEXISTANT"
  - PE_TROP_LOIN rattaché à S1 mais situé à 1 200 m du tracé de S1 (> 500 m, cas limite 8)
Quand l'import est exécuté
Alors PE_PROCHE est accepté et inséré en base
Et PE_SANS_SENTIER, PE_SENTIER_ABSENT et PE_TROP_LOIN sont tous trois refusés avec leur motif respectif sans bloquer PE_PROCHE
```

## Données

*Paramètre `distanceMaxPointEauMetres` injecté pour le test (en attente de confirmation client).*

| Point d'eau | Rattachement déclaré | Distance au tracé `S1` (PostGIS `ST_Distance` sphéroïde) | Attendu |
|---|---|---:|---|
| `PE_PROCHE` | `["S1"]` | `180 m <= 500 m` | Accepté |
| `PE_SANS_SENTIER` | `[]` | — | Refusé (`sentier manquant`) |
| `PE_SENTIER_ABSENT` | `["S_INEXISTANT"]` | — | Refusé (`sentier de rattachement introuvable`) |
| `PE_TROP_LOIN` | `["S1"]` | `1 200 m > 500 m` | Refusé (`distance maximale dépassée`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| `ajoutes` (points d'eau) / `refuses` | `1` (`PE_PROCHE`) / `3` (`PE_SANS_SENTIER`, `PE_SENTIER_ABSENT`, `PE_TROP_LOIN`) |
| En base `db-test` | Seul `PE_PROCHE` présent |

## Ce que ce cas ne vérifie pas

- La sélection et déduplication au moment d'un itinéraire utilisateur → `CASE-CALC-18` ;
- Les points d'eau situés hors du contour de La Réunion → `CASE-REF-16`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_19_refus_point_eau_sans_sentier_ou_hors_distance_max`
**Fichier :** `server/tests/tests-integration/ref/case-ref-19.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie le calcul de distance PostGIS entre géométrie point d'eau et tracé sentier par rapport au paramètre injecté (`ADR-002`/`ADR-011` pt 14).
- [ ] Le test vérifie le refus avec motif pour point d'eau sans sentier, avec sentier inexistant et hors distance max (`cas limite 8`).
- [ ] Le nom du test contient `CASE_REF_19`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

