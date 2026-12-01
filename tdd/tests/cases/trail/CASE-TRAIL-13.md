# CASE-TRAIL-13 — Aucun parcours proche : aucun tracé inventé

**Spécification :** `SPEC-TRAIL-03`
**Critère d'acceptation :** `AC-3` ; cas limite 2
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

S'il n'existe aucun itinéraire valide ni parcours proche, l'application l'indique
et ne renvoie aucun tracé (`R-01`). Le CDC ne prévoit pas cette situation. Si cette
règle casse, l'utilisateur peut recevoir un parcours hors des sentiers balisés ou
qui ne respecte pas ses limites.

## Cas

```gherkin
Étant donné ces réseaux, testés séparément :
  | n° | sentiers du référentiel                                         |
  | 1  | S1, de A à B, « facile », 800 m de dénivelé positif              |
  | 2  | S1, de A à B, « difficile », 400 m de dénivelé positif           |
  | 3  | S1, de A à D, « facile », 800 m ; S2, de C à G, « facile », 100 m |

Quand l'utilisateur fait ces recherches avec un dénivelé accepté de 500 m :
  | n° | départ et arrivée | difficulté maximale |
  | 1  | de A à B          | aucune              |
  | 2  | de A à B          | moyen               |
  | 3  | de A à C          | aucune              |
Alors les contraintes bloquantes sont :
  | n° | contrainte                                      |
  | 1  | dénivelé accepté, avec un minimum de 800 m      |
  | 2  | difficulté maximale                             |
  | 3  | « A » et « C » non reliés                       |
Et chaque résultat indique qu'aucun parcours proche n'a été trouvé
Et aucun résultat ne contient de tracé

# Le réseau 1 permet bien un trajet
Quand l'utilisateur refait la recherche 1 avec un dénivelé accepté de 800 m
Alors le trajet choisi emprunte « S1 »
Et aucune contrainte bloquante n'est indiquée
```

## Données

| Élément | Valeur |
|---|---:|
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Longueurs | 4 km pour chaque `S1`, 2 km pour `S2` |
| Dénivelé négatif | 0 m pour tous les sentiers |
| Jonctions entre `S1` et `S2` dans le réseau 3 | aucune |
| Type de sortie | aller simple pour toutes les recherches |
| Départs et arrivées saisis | exactement à l'extrémité d'un sentier |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Recherche 1 | bloquée, minimum de 800 m | `S1` est le seul sentier : 800 > 500 |
| Recherche 2 | bloquée par la difficulté seulement | 400 ≤ 500, mais « difficile » > « moyen » |
| Recherche 3 | bloquée, points non reliés | aucune jonction entre les deux réseaux |
| Parcours proches depuis `A` | 0 pour chaque recherche | `S1` est le seul sentier au départ de `A` et dépasse une limite ; `S2` ne part pas de `A` |
| Tracés renvoyés par les recherches bloquées | 0 sur 3 | ni trajet choisi, ni parcours proche, ni trajet conseillé |
| Recherche 1 avec 800 m | `S1`, sans contrainte | 800 ≤ 800 |

## Ce que ce cas ne vérifie pas

- le choix d'un parcours proche quand il existe, couvert par `CASE-TRAIL-11`, `CASE-TRAIL-12` et `CASE-TRAIL-40` ;
- plusieurs contraintes bloquantes, couvertes par `CASE-TRAIL-38` ;
- un départ hors référentiel, couvert par `CASE-TRAIL-39` ;
- le message affiché et l'absence de tracé à l'écran, couverts par `CASE-TRAIL-65` ;
- l'absence de trace dans le mode suggestion, avec ou sans trace proche, couverte par `CASE-TRAIL-17` ;
- l'absence de trajet conseillé, couverte par `CASE-TRAIL-31` ;
- la formulation exacte des messages.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_13_aucun_parcours_proche_aucun_trace`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-13.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test utilise un réseau séparé pour chacune des trois recherches bloquées.
- [ ] Le test vérifie la liste complète des contraintes de chaque recherche.
- [ ] Le résultat dit explicitement qu'aucun parcours proche n'a été trouvé.
- [ ] Le test vérifie qu'aucune partie du résultat ne contient de tracé, y compris entre « A » et « C ».
- [ ] La recherche acceptée prouve que `S1` est utilisable dans le réseau 1 quand les critères le permettent.
- [ ] Le test échoue si un parcours qui dépasse une limite est volontairement proposé.
- [ ] Le test échoue si une ligne droite est volontairement proposée entre le départ et l'arrivée.
- [ ] Le test échoue si un parcours qui part d'un autre point que « A » est volontairement proposé.
- [ ] Le test échoue si l'absence de parcours proche est volontairement présentée sans contrainte bloquante.
- [ ] Le nom du test contient `CASE_TRAIL_13`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
