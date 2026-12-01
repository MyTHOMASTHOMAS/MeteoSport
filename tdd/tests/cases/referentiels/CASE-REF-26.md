# CASE-REF-26 — Contenu d'un critère pilote (R-06), zone dédiée ou déduite (R-03) et indépendance multiple

**Spécification :** `SPEC-REF-05`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-007`, `ADR-008`

## Ce que ce cas protège

Afin que les règles propres aux sentiers pilotes (`REQ-023`, `R-06`) restent souples avant la recette tout en portant toutes les informations requises pour leur évaluation (`SPEC-CALC-06` / `SPEC-TRAIL-05`), chaque critère doit exprimer la sensibilité terrain (`radier submersible`, `boue`, `ravine`…), sa condition de déclenchement (ex. cumul sur période ou seuil instantané à l'heure de passage, sans imposer de schéma figé à 5 champs) et sa zone météo associée (explicite par hypothèse d'équipe ou déduite du tronçon `R-03`), et plusieurs critères sur un même sentier doivent être évalués indépendamment de sorte qu'un seul déclenché suffise à désactiver le sentier (`cas limite 1`).

## Cas

```gherkin
Étant donné un sentier pilote S1 doté de deux critères validés à la recette (cas limite 1) :
  - C1 : sensibilité "radier submersible", pluie cumulée 24 h >= 30 mm, zone météo déduite du tronçon ("Z_BAS")
  - C2 : sensibilité "boue", pluie instantanée à l'heure de passage >= 5 mm/h (sans champ période imposé), zone météo dédiée ("Z_AMONT")
Quand S1 est consulté puis évalué lorsque C1 reste sous seuil (10 mm) mais C2 dépasse son seuil (6 mm/h)
Alors la consultation retourne la sensibilité, la condition et la zone associée (déduite ou dédiée) pour C1 et C2
Et le déclenchement du seul critère C2 désactive immédiatement S1 (indépendance des critères, cas limite 1)
```

## Données

*Seuils injectés pour le test (`R-06`, en attente de validation définitive à la recette).*

| Critère sur `S1` | Sensibilité | Condition | Zone météo | Observation testée |
|---|---|---|---|---:|
| `C1` | `"radier submersible"` | `cumul24h >= 30 mm` | Déduite du tronçon (`"Z_BAS"`) | `10 mm` (`non_declenchee`) |
| `C2` | `"boue"` | `pluiePassage >= 5 mm/h` *(condition instantanée sans période)* | Dédiée explicite (`"Z_AMONT"`) | `6 mm/h` (`declenchee`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| Résultat évaluation `C1` / `C2` | `non_declenchee` / `declenchee` |
| État résultant de `S1` (`cas limite 1`) | Désactivé (`C2` seul suffit) |
| Forme acceptée | Critères à période et critères instantanés sans période tous deux acceptés sans schéma rigide à 5 champs |

## Ce que ce cas ne vérifie pas

- Le cas d'un critère non encore validé à la recette → `CASE-REF-30` ;
- L'impact d'une zone disparue → `CASE-REF-29`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_26_contenu_critere_pilote_zone_et_independance_multiple`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-26.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'acceptation de conditions à période et de conditions instantanées (sans schéma figé à 5 champs), avec zone déduite ou dédiée.
- [ ] Le test vérifie `cas limite 1` (un seul critère déclenché sur deux désactive le sentier).
- [ ] Le nom du test contient `CASE_REF_26`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

