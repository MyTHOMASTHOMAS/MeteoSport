# CASE-TRAIL-71 — Nouvelle heure choisie : tous les résultats recalculés

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** aucun AC dédié ; cas limite 5
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

L'utilisateur peut changer lui-même son heure de départ (`R-04`). La météo, l'état
des sentiers et le trajet conseillé doivent alors correspondre à la nouvelle heure
(`REQ-008`, `R-03`). Si cette règle casse, un ancien résultat peut faire croire
qu'un sentier est disponible alors qu'il est désactivé à la nouvelle heure.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 06h00, heure de La Réunion
Et un trajet choisi par « S2 », un sentier du panel parcouru en 1 heure
Et sa règle « pluie forte », déclenchée au-delà de 10 mm/h
Et une pluie prévue sur « S2 » de 1 mm/h avant 09h00, puis de 12 mm/h de 09h00 à 11h59
Et « Roche Écrite », disponible et conforme aux critères à toutes les heures utilisées
Et un utilisateur connecté

Quand il recherche ce trajet à 09h00, puis à 07h00, puis de nouveau à 09h00, sans autre changement
Alors les résultats sont :
  | résultat                      | départ à 09h00                      | départ à 07h00     |
  | passage sur S2                | 09h00 à 10h00                       | 07h00 à 08h00      |
  | pluie prévue sur S2           | 12 mm/h                             | 1 mm/h             |
  | état de S2                    | désactivé par une règle de sécurité | ouvert             |
  | verdict du trajet choisi      | à risque                            | favorable          |
  | explication du verdict        | règle « pluie forte » de S2         | aucun problème     |
  | veste de pluie                | présente                            | absente            |
  | trajet conseillé              | Roche Écrite, départ à 09h00        | aucun              |
Et les résultats de la troisième recherche sont identiques à ceux de la première
Et le trajet choisi emprunte toujours « S2 »
Et chaque départ utilisé est celui choisi par l'utilisateur
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 06h00 pour les trois recherches (La Réunion, UTC+4) |
| `S2` | 5 km, sur le parcours « La Possession → Mafate », ouvert selon sa source |
| « Roche Écrite » | `S4`, 6 km, dans une autre zone où la pluie prévue est de 1 mm/h |
| « Piton des Neiges » | fermé |
| Dénivelés et cotations | 0 m et « facile » pour tous les sentiers |
| Vitesse de test | 5 km/h (VMA du profil de 10 km/h × 50 %) |
| Règles de test | verdict « à risque » si la règle du sentier est déclenchée ; veste de pluie au-delà de 10 mm/h |
| Autres critères | aller simple, dénivelé accepté de 500 m, sans difficulté maximale |
| Explications | textes types, IA désactivée |
| Autres données | à jour et favorables ; aucune alerte ni vigilance |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Durée du passage sur `S2` | 1 h pour les deux heures de départ | 5 ÷ 5 |
| Départ à 09h00 | sentier désactivé | le passage utilise 12 mm/h ; 12 > 10 |
| Départ à 07h00 | sentier ouvert | le passage utilise 1 mm/h ; 1 ≤ 10 |
| Résultats du tableau qui changent avec l'heure | 7 sur 7 | les deux colonnes sont différentes sur chaque ligne |
| Trajets conseillés dans les trois recherches | 1, 0 et 1 | seulement quand `S2` est désactivé |
| Résultats différents entre la première et la troisième recherche | 0 | mêmes données et même heure de départ |

## Ce que ce cas ne vérifie pas

- l'absence d'horaire proposé par l'application, couverte par `CASE-TRAIL-32` ;
- une heure modifiée déjà passée, couverte par `CASE-TRAIL-04` ;
- l'heure envoyée par le formulaire, couverte par `CASE-TRAIL-01` ;
- les calculs refaits après un changement de sentier, couverts par `CASE-TRAIL-09` ;
- l'effet de la température sur la quantité d'eau, couvert par `CASE-CALC-10` ;
- l'annulation d'une validation GPX après une modification, couverte par `CASE-GPX-04` ;
- le remplacement des anciens résultats à l'écran.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_71_resultats_recalcules_pour_la_nouvelle_heure`
**Fichier :** server/tests/tests-integration/trail/case-trail-71.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée, qui ne change pas entre les trois recherches.
- [ ] Les trois recherches sont faites dans la même session et dans l'ordre du cas.
- [ ] Seule l'heure de départ change entre deux recherches ; elle est toujours indiquée comme modifiée par l'utilisateur.
- [ ] Les données externes ne changent pas pendant le test.
- [ ] Si le trajet conseillé ou les explications demandent un autre appel, le test le refait après chaque recherche.
- [ ] Le test vérifie les sept résultats du tableau pour chaque heure, sans se limiter au trajet conseillé.
- [ ] Le test compare tous les résultats de la première et de la troisième recherche, sauf les éléments techniques propres à chaque réponse.
- [ ] Le test vérifie que `S2` reste dans le trajet choisi, même lorsqu'il est désactivé.
- [ ] Le test échoue si l'un des sept résultats garde volontairement la valeur de la recherche précédente.
- [ ] Le test échoue si le trajet conseillé utilise volontairement une autre heure que celle choisie.
- [ ] Le test échoue si la première réponse est volontairement réutilisée à 07h00.
- [ ] Le nom du test contient `CASE_TRAIL_71`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
