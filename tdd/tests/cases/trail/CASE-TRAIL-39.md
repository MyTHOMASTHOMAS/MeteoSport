# CASE-TRAIL-39 — Départ ou arrivée trop éloigné des sentiers

**Spécification :** `SPEC-TRAIL-03`
**Critère d'acceptation :** `AC-5` ; cas limite 3
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un départ ou une arrivée trop éloigné de tout sentier du référentiel bloque la
recherche, avec une contrainte propre à ce point (`REQ-003`, `R-01`). Si cette règle
casse, l'utilisateur peut être envoyé loin du point choisi ou hors des sentiers
balisés. Un parcours proche est proposé seulement si le départ est utilisable
(décision `P-5`).

## Cas

```gherkin
Étant donné « S1 » de « A » à « B » et « S2 » de « A » à « D »
Et une distance maximale de 200 m entre un point saisi et un sentier

Quand l'utilisateur fait ces recherches avec un dénivelé accepté de 500 m :
  | n° | départ saisi   | arrivée saisie |
  | 1  | à 190 m de A   | en B           |
  | 2  | à 210 m de A   | en B           |
  | 3  | en A           | à 190 m de B   |
  | 4  | en A           | à 210 m de B   |
Alors les résultats sont :
  | n° | contrainte bloquante     | trajet ou parcours proche                  |
  | 1  | aucune                   | trajet choisi par S1                       |
  | 2  | départ hors référentiel  | aucun tracé                                |
  | 3  | aucune                   | trajet choisi par S1                       |
  | 4  | arrivée hors référentiel | parcours proche par S1, de A à B           |
Et les recherches 2 et 4 ne contiennent aucune autre contrainte
Et les recherches 2 et 4 ne contiennent aucun trajet choisi
Et la recherche 2 indique qu'aucun parcours proche n'a été trouvé
```

## Données

| Élément | Valeur |
|---|---:|
| `S1` | de `A` à `B`, 5 km, 400 m de dénivelé positif, « facile » |
| `S2` | de `A` à `D`, 4 km, 300 m de dénivelé positif, « facile » |
| Dénivelé négatif | 0 m pour les deux sentiers |
| Jonction déclarée | `A`, commune aux deux sentiers |
| Points saisis près de `A` | `A` est le point le plus proche sur les deux sentiers |
| Points saisis près de `B` | `B` est le point le plus proche sur les deux sentiers |
| Distance maximale entre un point saisi et un sentier | 200 m (paramètre de test) |
| Autres critères | aller simple, sans difficulté maximale |
| Lieu des points | La Réunion |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Recherches 1 et 3 | acceptées, par `S1` | 190 ≤ 200 |
| Recherche 2 | départ hors référentiel, aucun tracé | 210 > 200, sans départ utilisable pour un parcours proche |
| Recherche 4 | arrivée hors référentiel, parcours par `S1` | 210 > 200 ; entre 400 m et 300 m, 400 m est le plus proche sous 500 m |
| Liaisons entre le point saisi et le sentier | 0 sur 3 tracés renvoyés | recherches 1, 3 et 4 : tracés seulement sur les sentiers |

## Ce que ce cas ne vérifie pas

- les deux points hors référentiel dans une même recherche, couverts par `CASE-TRAIL-38` ;
- un point hors de La Réunion, couvert par `CASE-TRAIL-04` ;
- deux points sur des sentiers non reliés, couverts par `CASE-TRAIL-12` ;
- le choix général du parcours proche, couvert par `CASE-TRAIL-11` et `CASE-TRAIL-12` ;
- une distance exactement égale à la limite : la position calculée peut légèrement varier ;
- un point hors référentiel dans une suggestion de trace, que `SPEC-TRAIL-04` ne précise pas ;
- l'affichage des contraintes, couvert par `CASE-TRAIL-65`, et leur formulation exacte.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_39_point_hors_referentiel_signale`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-39.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test vérifie que les points placés sont bien à environ 190 m et 210 m de tous les sentiers.
- [ ] Le test fournit la distance maximale dans les paramètres, sans l'écrire dans le code testé.
- [ ] Le test vérifie que seule la contrainte du point concerné est renvoyée.
- [ ] Le test vérifie qu'aucun tracé ne relie le point saisi au sentier.
- [ ] Le test vérifie l'absence de tracé à la recherche 2 et le parcours par `S1` à la recherche 4.
- [ ] Les recherches 1 et 3 prouvent que le moteur ne refuse pas tous les points hors d'un sentier.
- [ ] Le test échoue si la distance maximale est volontairement ignorée pour le départ ou pour l'arrivée.
- [ ] Le test échoue si le départ et l'arrivée sont volontairement inversés dans la contrainte.
- [ ] Le test échoue si un parcours part volontairement d'un autre point quand le départ est hors référentiel.
- [ ] Le nom du test contient `CASE_TRAIL_39`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
