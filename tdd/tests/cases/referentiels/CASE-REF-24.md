# CASE-REF-24 — Conservation lors de l'import de la date de mise à jour source des points d'eau (REQ-104, R-07)

**Spécification :** `SPEC-REF-04`
**Critère d'acceptation :** `AC-11`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-005`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin que les moteurs de calcul et d'affichage (`SPEC-CALC-05`, `SPEC-REF-03`) puissent afficher la date réelle de la source externe des points d'eau et vérifier sa fraîcheur sans jamais inventer de date d'importation fictive, l'import d'un lot de points d'eau issus d'une source externe doit persister fidèlement la `dateMiseAJourSource` (ou `null` si absente) en base `db-test`. *(Extension inter-specs alignée sur `SPEC-CALC-05`.)*

## Cas

```gherkin
Étant donné un fichier d'import contenant :
  - un sentier S1 valide
  - PE_EXTERNE rattaché à S1 et accompagné d'une date de source externe dateMiseAJourSource = "2026-05-20T14:30:00+04:00"
  - PE_INTERNE rattaché à S1 sans source externe (dateMiseAJourSource = null)
Quand l'import est exécuté sous Horloge.maintenant() = "2026-06-15T09:00:00+04:00" (TZ=UTC)
Alors PE_EXTERNE est stocké en base avec exactement dateMiseAJourSource = "2026-05-20T14:30:00+04:00" (et non la date d'import 2026-06-15)
Et PE_INTERNE est stocké avec dateMiseAJourSource = null (zéro date inventée)
```

## Données

| Point d'eau importé | Horloge d'exécution d'import | `dateMiseAJourSource` fournie | Valeur attendue en `db-test` |
|---|---|---:|---:|
| `PE_EXTERNE` | `2026-06-15T09:00:00+04:00` | `2026-05-20T14:30:00+04:00` | `2026-05-20T14:30:00+04:00` (exacte) |
| `PE_INTERNE` | `2026-06-15T09:00:00+04:00` | `null` | `null` (non remplie par l'horloge d'import) |

## Résultat attendu, calculé à la main

| Grandeur lue après import | Valeur attendue |
|---|---|
| `PE_EXTERNE.dateMiseAJourSource` | Instant exact égal à `2026-05-20T14:30:00+04:00` (`TZ=UTC` → `2026-05-20T10:30:00.000Z`) |
| `PE_INTERNE.dateMiseAJourSource` | `null` |

## Ce que ce cas ne vérifie pas

- Le contrôle ultérieur de péremption et le repli `R-07` → `CASE-REF-13`, `CASE-CALC-38`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_24_import_conserve_date_mise_a_jour_source_points_eau`
**Fichier :** `server/tests/tests-integration/ref/case-ref-24.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la conservation stricte de `dateMiseAJourSource` sans la remplacer par la date d'exécution de l'import (`TZ=UTC`).
- [ ] Le test vérifie que l'absence de date externe reste `null` (aucune date inventée).
- [ ] Le nom du test contient `CASE_REF_24`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

