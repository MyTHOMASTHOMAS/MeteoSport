# CASE-CALC-15 — Couverture des zones aller-retour, déclenchement au retour seul et heure non estimable

**Spécification :** `SPEC-CALC-04`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-003`, `ADR-008`

## Ce que ce cas protège

Afin qu'un changement météo survenant en fin de sortie ne prenne jamais l'usager au dépourvu, la recommandation d'équipement doit évaluer toutes les zones traversées à l'aller comme au retour à leurs créneaux de passage respectifs — y compris si un seuil n'est franchi qu'au retour (`cas limite 3`) — tout en ignorant sans inventer les tronçons dont l'heure de passage n'est pas estimable faute d'altitude (`cas limite 6`), avec un signalement explicite.

## Cas

```gherkin
Étant donné un parcours aller-retour passant en Zone 1 à l'aller (07:00) puis en Zone 2 (09:00), puis revenant en Zone 1 au retour (13:00)
Et que le temps reste calme à l'aller mais qu'une pluie forte (>= 0,5 mm/h) ou un vent fort (>= 50 km/h) survient en Zone 1 à 13:00 (retour uniquement, cas limite 3)
Quand l'équipement est calculé
Alors la veste imperméable est recommandée avec le motif pointant sur Zone 1 à 13:00 (retour)
Et si un second parcours inclut un tronçon sans altitude rendant l'heure de passage du tronçon suivant non estimable (cas limite 6)
Alors les conditions horaires de ce tronçon ne sont pas inventées et un avertissement signale que son équipement météo n'a pu être évalué
```

## Données

| Élément | Parcours A (`cas limite 3`) | Parcours B (`cas limite 6`) |
|---|---|---|
| Passages calculés (`UTC+4`) | `Zone 1` aller (`07:00`) ; `Zone 2` sommet (`09:00`) ; `Zone 1` retour (`13:00`) | `Zone 1` aller (`07:00`) ; `Tronçon T2` (`altitude = null` → passage `Zone 2` non estimable) |
| Météo | `Zone 1` `07:00` : `0 mm/h, 15 km/h` ; `Zone 2` `09:00` : `0 mm/h, 20 km/h` ; `Zone 1` `13:00` : `pluie 3,0 mm/h` | `Zone 1` `07:00` : `0 mm/h` ; `Zone 2` : données présentes mais heure de passage `null` |
| Grille `REQ-012` | Seuil pluie `>= 0,5 mm/h` → `Veste imperméable`, `Protection de sac` | Identique |

## Résultat attendu, calculé à la main

| Cas | Résultat attendu |
|---|---|
| Parcours A (`cas limite 3`) | `Veste imperméable` et `Protection de sac` ajoutés avec motif mentionnant `Zone 1`, `retour`, `13:00` et `3,0 mm/h` |
| Parcours B (`cas limite 6`) | Liste de base + évaluation de `Zone 1` à `07:00` uniquement ; aucune heure inventée pour `Zone 2` ; drapeau/avertissement explicite signalant la portion horaire non évaluable (`Zone 2`) |

## Ce que ce cas ne vérifie pas

- La déduplication lorsqu'un même article est déclenché à l'aller ET au retour → `CASE-CALC-16` ;
- Une prévision météo absente ou périmée (`R-07`) sur une zone dont l'heure est connue → `CASE-CALC-17`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_15_couverture_aller_retour_et_heure_non_estimable`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-15.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie `cas limite 3` (seuil franchi uniquement sur le créneau retour d'une zone traversée).
- [ ] Le test vérifie `cas limite 6` (aucune heure inventée pour le tronçon aval sans altitude + signalement).
- [ ] Le nom du test contient `CASE_CALC_15`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

