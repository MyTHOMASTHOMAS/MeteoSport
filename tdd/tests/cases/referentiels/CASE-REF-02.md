# CASE-REF-02 — Identification des sentiers appartenant au panel pilote et distinction hors panel (REQ-023)

**Spécification :** `SPEC-REF-01`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-002`, `ADR-007`, `ADR-011`

## Ce que ce cas protège

Afin que le trajet conseillé (`SPEC-TRAIL-07`) et l'évaluation de sécurité (`SPEC-CALC-06`) séparent avec exactitude les sentiers calibrés du panel pilote (appartenant à l'un des trois parcours pilotes `REQ-023`) des sentiers hors panel (`cas limite 3`), la lecture du référentiel en `db-test` doit identifier sans ambiguïté l'appartenance au panel pilote de chaque sentier (qu'elle dérive de la composition des parcours pilotes ou d'un marquage vérifié cohérent).

## Cas

```gherkin
Étant donné la base de test "db-test" contenant :
  - le sentier S1 intégré au parcours pilote "Roche Écrite"
  - le sentier S2 intégré au parcours pilote "La Possession -> Mafate"
  - le sentier S3 présent dans le référentiel mais n'appartenant à aucun des 3 parcours pilotes (cas limite 3)
Quand l'application interroge le référentiel des sentiers
Alors S1 et S2 sont identifiés comme appartenant au panel pilote (estPanelPilote = true)
Et S3 est identifié comme hors panel pilote (estPanelPilote = false, utilisable en trajet choisi uniquement)
```

## Données

| Sentier | Présence dans un parcours pilote (`SPEC-REF-05`) | Attendu `estPanelPilote` |
|---|---|---:|
| `S1` (`Roche Écrite`) | Membre de `parcours-roche-ecrite` | `true` |
| `S2` (`Canalisation Orangers`) | Membre de `parcours-possession-mafate` | `true` |
| `S3` (`Sentier Hors Panel`) | Aucun parcours pilote | `false` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| `S1.estPanelPilote` et `S2.estPanelPilote` | `true` |
| `S3.estPanelPilote` | `false` (toujours présent dans le référentiel pour un trajet choisi) |

## Ce que ce cas ne vérifie pas

- La description ordonnée des 3 parcours pilotes et leurs critères propres → `CASE-REF-25` à `CASE-REF-30` ;
- L'usage en trajet choisi vs exclusion du trajet conseillé → `CASE-TRAIL-*`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_REF_02_identification_sentiers_panel_pilote_et_hors_panel`
**Fichier :** `server/tests/tests-integration/ref/case-ref-02.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie la distinction nette entre sentiers du panel pilote et sentiers hors panel depuis `db-test`.
- [ ] Le test vérifie `cas limite 3` (le sentier hors panel reste bien lisible dans le référentiel).
- [ ] Le nom du test contient `CASE_REF_02`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

