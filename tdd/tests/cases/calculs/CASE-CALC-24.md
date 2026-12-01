# CASE-CALC-24 — Itinéraire hors panel pilote ou mixte : grille générale et mention indicative

**Spécification :** `SPEC-CALC-06`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-008`

## Ce que ce cas protège

Afin que l'utilisateur sache clairement lorsqu'un verdict repose sur des seuils généraux non calibrés pour un sentier spécifique, un itinéraire composé uniquement de sentiers hors panel pilote doit appliquer la grille générale (y compris la pluie récente) avec la mention « `indicatif, sentier non calibré` », et un itinéraire mixte pilote + non pilote (`cas limite 6`) doit attacher cette mention aux tronçons concernés et nuancer le verdict global.

## Cas

```gherkin
Étant donné un itinéraire A composé uniquement d'un sentier non calibré NP1 (estPilote = false)
Et un itinéraire B mixte composé du sentier pilote calibré S1 puis du sentier non calibré NP1 (cas limite 6)
Quand le verdict est calculé pour les deux itinéraires en conditions météo clémentes
Alors l'itinéraire A est évalué via la grille générale et porte la mention obligatoire "indicatif, sentier non calibré"
Et l'itinéraire B porte la mention "indicatif, sentier non calibré" rattachée à NP1 et nuance le verdict global de l'itinéraire mixte
```

## Données

| Scénario | Sentiers | Conditions météo / pluie récente |
|---|---|---|
| Itinéraire A (non pilote pur) | `NP1` (`estPilote = false`, `Zone A`, `08:00`) | Vent `20 km/h`, `22 °C`, pluie `0 mm/h`, cumul pluie 48 h `5 mm` (< seuil `40 mm`) |
| Itinéraire B (mixte, `cas limite 6`) | `S1` (`estPilote = true`, `Zone A`, `08:00`) + `NP1` (`estPilote = false`, `Zone A`, `09:00`) | Identiques |

## Résultat attendu, calculé à la main

| Grandeur | Itinéraire A (`NP1`) | Itinéraire B (`S1 + NP1`) |
|---|---|---|
| Verdict | `favorable` | `favorable` |
| Mention `indicatif, sentier non calibré` | Présente sur le verdict et rattachée à `NP1` | Présente sur `NP1` et nuançant le verdict global (`estMixteNonCalibre = true`) |
| Règles propres appliquées sur `NP1` | Grille générale uniquement (aucune règle `R-06` spécifique) | Grille générale sur `NP1` + règles propres sur `S1` |

## Ce que ce cas ne vérifie pas

- Le déclenchement de la pluie récente sur sentier pilote vs non pilote → `CASE-CALC-26` ;
- Le rendu textuel par modèle ou IA → `CASE-CALC-28`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_24_sentiers_non_pilotes_et_mixtes_mention_indicative`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-24.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'évaluation par grille générale et la mention `indicatif, sentier non calibré` sur un parcours hors panel.
- [ ] Le test vérifie la nuance globale et le rattachement par tronçon sur un parcours mixte (`cas limite 6`).
- [ ] Le nom du test contient `CASE_CALC_24`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

