# CASE-CALC-39 — Heure de passage non estimable pour tronçon sans altitude : critères non évaluables et verdict incomplet

**Spécification :** `SPEC-CALC-06`
**Critère d'acceptation :** `AC-8`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-008`

## Ce que ce cas protège

Afin que l'absence d'altitude sur un tronçon du tracé (`SPEC-CALC-01` `cas limite 5` / `SPEC-CALC-06` `cas limite 10`) n'entraîne jamais l'invention d'une heure de passage ni un faux verdict `favorable`, lorsque l'heure de passage sur un ou plusieurs tronçons est `non estimable`, le moteur de verdict doit : (1) ne calculer ni inventer aucune évaluation horaire sur ces tronçons, (2) marquer les critères horaires dépendants « `non évaluable` », et (3) interdire le verdict `favorable` (plancher `défavorable`, ou `à risque` si un autre danger avéré s'applique) avec la mention « `verdict incomplet` ».

## Cas

```gherkin
Étant donné un itinéraire dont le tronçon T1 dispose d'une altitude et traverse Zone A à 07:30 (météo verte)
Et dont le tronçon T2 n'a pas de données d'altitude (altitude = null), rendant l'heure de passage sur T2 et les tronçons suivants (Zone B) non estimable
Et que toutes les sources météo externes sont fraîches et disponibles
Quand le verdict est calculé pour cet itinéraire (avec un sous-cas A sans autre alerte et un sous-cas B avec sentier S1 fermé R-02)
Alors aucune heure de passage ni condition horaire n'est inventée pour T2 / Zone B
Et les critères horaires dépendant de T2 / Zone B sont marqués "non évaluable"
Et le sous-cas A retourne un verdict "défavorable" (jamais "favorable") avec la mention "verdict incomplet"
Et le sous-cas B retourne un verdict "à risque" avec la mention "verdict incomplet"
```

## Données

| Élément | Sous-cas A (sans autre danger) | Sous-cas B (avec fermeture `R-02`) |
|---|---|---|
| `T1` (`Zone A`, altitude présente) | Passage `07:30`, météo verte, statut `ouvert` | Passage `07:30`, `S1` `fermé R-02` |
| `T2` (`Zone B`, `altitude = null`) | Heure de passage `null` (`non estimable`) | Heure de passage `null` (`non estimable`) |
| Sources externes | Prévisions horaires et vigilances fraîches | Prévisions horaires et vigilances fraîches |

## Résultat attendu, calculé à la main

| Grandeur | Sous-cas A | Sous-cas B |
|---|---|---|
| Heure de passage sur `T2` / `Zone B` | `null` (jamais extrapolée) | `null` (jamais extrapolée) |
| Statut des critères horaires `T2` / `Zone B` | `non évaluable` (faute d'heure de passage) | `non évaluable` |
| Verdict retourné | `défavorable` (jamais `favorable`) | `à risque` (`S1` fermé `R-02`) |
| `verdict incomplet` | `true` | `true` |

## Ce que ce cas ne vérifie pas

- Le blocage provenant d'une source externe absente ou périmée (`R-07`) → `CASE-CALC-27` ;
- La détection initiale de l'absence d'altitude dans le moteur de temps → `CASE-CALC-01` ;
- L'impact sur le ravitaillement et l'équipement → `CASE-CALC-09`, `CASE-CALC-15`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_39_heure_passage_non_estimable_criteres_non_evaluables_et_verdict_incomplet`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-39.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie qu'aucune heure de passage ni évaluation horaire n'est inventée en aval d'un tronçon sans altitude.
- [ ] Le test vérifie les deux sous-cas (`défavorable` + `verdict incomplet`, et `à risque` + `verdict incomplet` si autre danger).
- [ ] Le nom du test contient `CASE_CALC_39`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

