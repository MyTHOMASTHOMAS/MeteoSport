# CASE-REF-20 — Refus à l'import d'un sentier sans altitude sur une partie de son tracé

**Spécification :** `SPEC-REF-04`
**Critère d'acceptation :** `AC-7`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin que les calculs de temps de parcours par dénivelé (`SPEC-CALC-01`) et le découpage météo par plages d'altitude (`SPEC-METEO-02`) disposent d'altitudes fiables sur 100 % des sommets (`SPEC-REF-01` `cas limite 5`), l'import doit refuser avec motif explicite tout sentier dont au moins un sommet du tracé est dépourvu d'altitude (`Z = null` / coordonnée 2D uniquement, `cas limite 9`), sans empêcher le chargement des sentiers complets du fichier. *(Hypothèse d'équipe cohérente avec `SPEC-CALC-01` cas limite 5.)*

## Cas

```gherkin
Étant donné un fichier d'import contenant :
  - S_VALIDE dont tous les sommets possèdent [lon, lat, altitude]
  - S_SANS_ALTITUDE dont le 1er sommet a [55.44, -20.96, 1200] mais le 2e sommet omet l'altitude [55.45, -20.97] (ou Z = null, cas limite 9)
Quand l'import est lancé sur "db-test"
Alors S_VALIDE est ajouté en base
Et S_SANS_ALTITUDE est refusé avec un motif explicite d'altitude manquante et absent de "db-test"
```

## Données

| Sentier | Sommets `GeoJSON LineString` | Attendu |
|---|---|---|
| `S_VALIDE` | `[[55.440, -20.960, 1200], [55.445, -20.968, 1380]]` | Ajouté en `db-test` |
| `S_SANS_ALTITUDE` | `[[55.440, -20.960, 1200], [55.445, -20.968]]` (sommet 2D sans `Z`) | Refusé (`altitude manquante sur le tracé`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| `ajoutes` / `refuses` | `1` (`S_VALIDE`) / `1` (`S_SANS_ALTITUDE`) |
| Motif de refus | Contient `"S_SANS_ALTITUDE"` et `"altitude"` |
| État `db-test` | `S_VALIDE` présent ; `S_SANS_ALTITUDE` absent |

## Ce que ce cas ne vérifie pas

- Le filet défensif côté moteur si un tronçon existant en base était néanmoins dépourvu d'altitude → `CASE-CALC-01`, `CASE-CALC-09`, `CASE-CALC-15`, `CASE-CALC-39`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_20_refus_import_sentier_sans_altitude`
**Fichier :** `server/tests/tests-integration/ref/case-ref-20.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie le rejet d'un sentier comportant au moins un sommet sans coordonnée `Z` / `null` (`cas limite 9`), tout en chargeant les sentiers valides du lot.
- [ ] Le nom du test contient `CASE_REF_20`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

