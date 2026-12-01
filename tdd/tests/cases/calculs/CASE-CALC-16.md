# CASE-CALC-16 — Déduplication des équipements et agrégation des motifs multiples

**Spécification :** `SPEC-CALC-04`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** modéré
**ADR liés :** `ADR-008`

## Ce que ce cas protège

Afin que la checklist de sac reste lisible et n'affiche jamais trois fois la même ligne (`cas limite 1`), un équipement requis par plusieurs zones ou plusieurs passages (aller et retour) ne doit apparaître qu'une seule fois, avec un motif agrégeant l'ensemble des zones et heures déclenchantes.

## Cas

```gherkin
Étant donné un parcours où la pluie dépasse le seuil (>= 0,5 mm/h) sur Zone A à l'aller (08:00), sur Zone B (10:00) et sur Zone A au retour (13:00)
Quand la recommandation d'équipement est générée
Alors l'article "Veste imperméable" n'apparaît qu'une seule fois dans la liste
Et son motif agrège les trois occurrences déclenchantes : (Zone A aller 08:00, Zone B 10:00, Zone A retour 13:00)
```

## Données

| Passage | Zone | Heure (`UTC+4`) | Pluie prévue |
|---|---|---|---:|
| Aller 1 | `Zone A` | `08:00` | `1,2 mm/h` |
| Sommet | `Zone B` | `10:00` | `2,5 mm/h` |
| Retour 1 | `Zone A` | `13:00` | `0,8 mm/h` |

*Grille injectée : seuil pluie `>= 0,5 mm/h` → `Veste imperméable`, `Protection de sac`.*

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue |
|---|---|
| Nombre d'occurrences de `Veste imperméable` | `1` (jamais `3`) |
| Nombre d'occurrences de `Protection de sac` | `1` |
| Contenu du motif agrégé | Contient les 3 déclenchements : `Zone A` (`08:00`), `Zone B` (`10:00`), `Zone A` (`13:00`) |

## Ce que ce cas ne vérifie pas

- La liste complète des 4 familles de seuils météo → `CASE-CALC-14` ;
- Les zones à prévision indisponible → `CASE-CALC-17`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_CALC_16_deduplication_equipements_et_agregation_motifs`
**Fichier :** `server/tests/tests-unitaires/calc/case-calc-16.test.ts`

## Revue du test automatisé

- [ ] Le test vérifie l'unicité de chaque identifiant d'équipement dans la liste retournée.
- [ ] Le test vérifie que toutes les zones et heures déclenchantes figurent dans le motif agrégé.
- [ ] Le nom du test contient `CASE_CALC_16`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

