# CASE-TRAIL-59 — Classement des candidats au trajet conseillé

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-14` ; cas limite 12
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Les candidats disponibles sont classés selon quatre critères, dans cet ordre :
verdict, départ et arrivée conservés, absence d'alerte, puis proximité du départ
(`REQ-029`, `R-19`, décision de l'équipe). Si cette règle casse, un parcours plus
proche mais plus dangereux peut être conseillé. Sans meilleur choix, un candidat
« à risque » est proposé avec un avertissement. Les détails suivent `P-8` et `P-9`.

## Cas

```gherkin
Étant donné un trajet choisi de « A » à « B », avec un sentier désactivé du panel
Et ces candidats disponibles et conformes aux filtres, testés séparément :
  | n° | candidat 1                                         | candidat 2                                           |
  | 1  | Roche Écrite : favorable, 30 km                    | Piton des Neiges : à risque, 5 km                    |
  | 2  | Roche Écrite : défavorable, 30 km                  | Piton des Neiges : à risque, 5 km                    |
  | 3  | Mafate : à risque, de A à B, 0 km                  | Roche Écrite : favorable, 30 km                      |
  | 4  | Mafate : favorable, de A à B, 0 km, une alerte     | Roche Écrite : favorable, 30 km                      |
  | 5  | Mafate : favorable, de A à C, 0 km, une alerte     | Roche Écrite : favorable, 30 km                      |
  | 6  | Roche Écrite : favorable, 30 km                    | Piton des Neiges : favorable, 5 km                   |
  | 7  | Roche Écrite : favorable, 10 km                    | Piton des Neiges : favorable, 10 km                  |
  | 8  | Roche Écrite : à risque, 30 km                     | Piton des Neiges : à risque, 5 km                    |
  | 9  | Roche Écrite : à risque, 30 km                     | aucun                                                |

Quand l'application choisit le trajet conseillé
Alors les résultats sont :
  | n° | trajet conseillé  | avertissement pour un trajet à risque |
  | 1  | Roche Écrite      | non                                   |
  | 2  | Roche Écrite      | non                                   |
  | 3  | Roche Écrite      | non                                   |
  | 4  | Mafate            | non                                   |
  | 5  | Roche Écrite      | non                                   |
  | 6  | Piton des Neiges  | non                                   |
  | 7  | Roche Écrite      | non                                   |
  | 8  | Piton des Neiges  | oui                                   |
  | 9  | Roche Écrite      | oui                                   |
Et un seul trajet conseillé est donné à chaque fois
```

## Données

| Élément | Valeur |
|---|---:|
| Distances du tableau | à vol d'oiseau, entre le départ saisi en `A` et le départ du candidat |
| Arrivée de « Roche Écrite » dans l'essai 6 | à 1 km de `A`, donc plus proche que le départ de « Piton des Neiges » |
| « Roche Écrite » et « Piton des Neiges » | ne partent pas de `A` et n'arrivent pas en `B` |
| Alertes non indiquées dans le tableau | aucune |
| Identifiants | « pilote-1 » pour Mafate, « pilote-2 » pour Roche Écrite et « pilote-3 » pour Piton des Neiges |
| Sentier désactivé, essais 3 à 5 | sur le parcours « Piton des Neiges », qui est donc écarté |
| Sentier désactivé, autres essais | sur le parcours « Mafate », qui est donc écarté |
| « Piton des Neiges » dans l'essai 9 | fermé |
| Vigilance | aucune |
| Verdicts | fournis en entrée au moteur de sélection |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Essais 1 et 2 | « Roche Écrite » | favorable > à risque, puis défavorable > à risque, même avec 30 km contre 5 km |
| Essai 3 | « Roche Écrite » | le verdict passe avant le départ et l'arrivée conservés |
| Essai 4 | « Mafate » | même verdict ; il conserve les deux, ce qui passe avant l'absence d'alerte |
| Essai 5 | « Roche Écrite » | « Mafate » garde seulement le départ, ce qui ne compte pas (`P-8`) ; « Roche Écrite » n'a pas d'alerte |
| Essai 6 | « Piton des Neiges » | 5 km < 30 km entre les départs ; l'arrivée à 1 km ne compte pas |
| Essai 7 | « Roche Écrite » | distances égales ; « pilote-2 » est avant « pilote-3 » (`P-9`) |
| Essai 8 | « Piton des Neiges » | deux verdicts « à risque », donc le plus proche : 5 km < 30 km |
| Essai 9 | « Roche Écrite » | seul candidat disponible, proposé en dernier recours |
| Trajets avec un avertissement | 2 sur 9 | seulement les essais 8 et 9, dont le trajet choisi est « à risque » |

## Ce que ce cas ne vérifie pas

- l'effet d'une alerte sur le classement, couvert en détail par `CASE-TRAIL-43` ;
- la disponibilité et les filtres des candidats, couverts par `CASE-TRAIL-27` et `CASE-TRAIL-28` ;
- l'absence de candidat disponible, couverte par `CASE-TRAIL-31` ;
- le calcul du verdict, couvert par `CASE-CALC-21` ;
- une vigilance dans le secteur du candidat, couverte par `CASE-TRAIL-58` ;
- la sélection reproductible, couverte par `CASE-TRAIL-54` ;
- l'affichage de l'avertissement, couvert par `CASE-TRAIL-76`, et sa formulation exacte.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_59_classement_des_candidats`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-59.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Chaque essai contient au plus deux candidats, car le sentier désactivé écarte son parcours.
- [ ] Le test fournit les positions ; le moteur calcule les distances à vol d'oiseau et vérifie le départ et l'arrivée.
- [ ] Dans l'essai 7, les positions donnent exactement la même distance au calcul.
- [ ] Le test refait les neuf essais avec les candidats dans l'ordre inverse et obtient les mêmes résultats.
- [ ] Le test vérifie l'avertissement du trajet choisi comme conseil et son absence dans les essais 1 à 7.
- [ ] Les essais 1 à 3 prouvent que le verdict est le premier critère.
- [ ] Les essais 4 et 5 ne diffèrent que par l'arrivée du parcours « Mafate ».
- [ ] Le test échoue si l'ordre de deux critères est volontairement inversé.
- [ ] Le test échoue si garder seulement le départ suffit volontairement.
- [ ] Le test échoue si la distance vers l'arrivée est volontairement utilisée.
- [ ] Le test échoue si un candidat « à risque » est volontairement écarté ou proposé sans avertissement.
- [ ] Le test échoue si l'ordre des données reçues départage volontairement l'essai 7.
- [ ] Le nom du test contient `CASE_TRAIL_59`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
