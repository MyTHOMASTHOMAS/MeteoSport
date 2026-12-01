# CASE-REF-27 — Absence stricte de critères propres sur un sentier hors panel pilote (R-19)

**Spécification :** `SPEC-REF-05`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-007`, `ADR-008`

## Ce que ce cas protège

Afin que les règles propres `R-06` restent réservées exclusivement au panel pilote (`REQ-023`, `R-19`), le contrôleur métier (`import-check.engine.ts` / modèle référentiel) doit vérifier qu'un sentier hors panel ne porte aucun critère propre et rejeter toute association de critère à un sentier hors panel (`cas limite 5`).

## Cas

```gherkin
Étant donné un sentier S_HORS_PANEL (estPanelPilote = false)
Quand le moteur de contrôle référentiel (import-check.engine) valide d'une part S_HORS_PANEL avec criteres = [] et d'autre part S_HORS_PANEL avec un critère C1 attaché (cas limite 5)
Alors S_HORS_PANEL sans critère est valide et conserve criteres = []
Et S_HORS_PANEL avec C1 est rejeté avec le motif "critères réservés au panel pilote"
```

## Données

| Cas | Sentier | `estPanelPilote` | `criteres` fournis |
|---|---|---:|---|
| Nominal hors panel | `S_HORS_PANEL` | `false` | `[]` |
| Invalide (`cas limite 5`) | `S_HORS_PANEL` | `false` | `[{ id: "C1", sensibilite: "boue", ... }]` |

## Résultat attendu, calculé à la main

| Cas | Résultat `import-check.engine` | Critères associés |
|---|---|---:|
| Nominal hors panel | Valide | `0` (`criteres = []`) |
| `cas limite 5` | Refusé (`"critères réservés au panel pilote"`) | `0` (critère rejeté) |

## Ce que ce cas ne vérifie pas

- L'application persistée lors du CLI d'import complet en `db-test` → `CASE-REF-23` ;
- L'application de la grille générale aux sentiers hors panel → `CASE-CALC-24`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_27_sentier_hors_panel_sans_criteres_propres`
**Fichier :** `server/tests/tests-unitaires/ref/case-ref-27.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie de façon unitaire l'absence de critère propre sur sentier hors panel et le refus `cas limite 5`.
- [ ] Le nom du test contient `CASE_REF_27`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

