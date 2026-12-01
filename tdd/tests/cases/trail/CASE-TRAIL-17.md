# CASE-TRAIL-17 — Aucune trace dans la plage : trace la plus proche proposée

**Spécification :** `SPEC-TRAIL-04`
**Critère d'acceptation :** `AC-4` ; cas limites 1 et 7
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Si aucune trace ne correspond à la distance ou au niveau demandé, l'application
nomme cette contrainte et propose la trace la plus proche de la plage (`REQ-010`,
`SPEC-TRAIL-03`). Si cette règle casse, l'utilisateur n'a aucune solution, ou reçoit
une trace plus éloignée de sa demande. L'équipe suppose que les filtres saisis
restent respectés. À écart égal, l'ordre des identifiants départage les traces
(décision `P-9`). Si un filtre écarte une trace située dans la plage, la décision
`P-15` précise quelles contraintes nommer.

## Cas

```gherkin
Étant donné ces réseaux, testés séparément, où chaque sentier plat part de « A » :
  | n° | S1                    | S2                      |
  | 1  | 20 km                 | 32 km                   |
  | 2  | 32 km                 | 53 km                   |
  | 3  | 55 km                 | 35 km                   |
  | 5  | 20 km                 | 25 km                   |
  | 6  | 20 km                 | 45 km                   |
Et un réseau 4, où « S1 » mesure 32 km avec 500 m de dénivelé positif, et « S2 » 38 km avec 1 500 m

Quand l'utilisateur demande une trace en aller simple depuis « A » dans chaque réseau :
  | n°     | demande                                                     |
  | 1 à 3  | de 40 à 50 km                                               |
  | 4      | de 40 à 50 km, avec un dénivelé accepté de 1 000 m           |
  | 5 et 6 | niveau « confirmé », de 6 à 8 h                              |
Alors aucune trace n'est dans la plage, et chaque résultat contient une seule contrainte et une seule trace proche :
  | n° | contrainte | trace la plus proche |
  | 1  | distance   | S2, 32 km            |
  | 2  | distance   | S2, 53 km            |
  | 3  | distance   | S1, 55 km            |
  | 4  | distance   | S1, 32 km            |
  | 5  | niveau     | S2, 5 h              |
  | 6  | niveau     | S2, 9 h              |
Et aucune trace proche n'est présentée comme une trace dans la plage

# Filtres qui empêchent une suggestion (P-15)
Étant donné ces autres réseaux, testés séparément, où chaque sentier part de « A » :
  | n° | S1                             | S2                         |
  | 7  | 32 km, 500 m, « facile »       | 45 km, 1 500 m, « facile » |
  | 8  | 32 km, 1 500 m, « facile »     | 45 km, 1 500 m, « facile » |
  | 9  | 45 km, 1 500 m, « difficile »  | absent                     |
  | 10 | 45 km, 1 500 m, « difficile »  | 32 km, 1 500 m, « moyen »  |
  | 11 | 20 km, 500 m, « facile »       | 35 km, 1 500 m, « facile » |
Quand l'utilisateur demande une trace en aller simple depuis « A », avec un dénivelé accepté de 1 000 m :
  | n°     | distance ou niveau             | difficulté maximale |
  | 7 et 8 | de 40 à 50 km                  | aucune              |
  | 9 et 10 | de 40 à 50 km                 | moyen               |
  | 11     | niveau « confirmé », de 6 à 8 h | aucune              |
Alors aucune suggestion ne respecte tous les critères, et les résultats sont :
  | n° | contraintes                        | trace proche          |
  | 7  | distance et dénivelé               | S1, 32 km             |
  | 8  | dénivelé                           | aucune                |
  | 9  | dénivelé et difficulté             | aucune                |
  | 10 | distance, dénivelé et difficulté   | aucune                |
  | 11 | niveau et dénivelé                 | S1, 4 h               |
Et les résultats 8 à 10 indiquent qu'aucune trace proche n'a été trouvée, sans contenir de tracé
```

## Données

| Élément | Valeur |
|---|---:|
| Jonction déclarée | `A`, commune à `S1` et `S2` dans chaque réseau |
| Dénivelé négatif | 0 m pour tous les sentiers |
| Cotations des réseaux 1 à 6 | « facile » pour tous les sentiers |
| Valeurs en mètres dans les réseaux 7 à 11 | dénivelé positif |
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Vitesse de test dans les réseaux 5, 6 et 11 | 5 km/h (VMA du profil de 10 km/h × 50 %) ; le dénivelé n'a pas d'effet dans cette règle de test |
| Plage du niveau « confirmé » | de 6 à 8 h (paramètre de test) |
| Filtres facultatifs | dénivelé accepté dans les réseaux 4 et 7 à 11 ; difficulté maximale dans les réseaux 9 et 10 |
| Nombre maximal de chemins explorés | 100 (paramètre de test), limite non atteinte |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Réseau 1 | `S2`, sous la plage | 40 − 32 = 8 km, contre 40 − 20 = 20 km |
| Réseau 2 | `S2`, au-dessus de la plage | 53 − 50 = 3 km, contre 40 − 32 = 8 km |
| Réseau 3 | `S1`, premier identifiant | écart de 5 km pour les deux : 55 − 50 et 40 − 35 |
| Réseau 4 | `S1` | `S2` est plus proche (2 km contre 8), mais 1 500 > 1 000 |
| Durées du réseau 5 | 4 h et 5 h : `S2` | 20 ÷ 5 et 25 ÷ 5 ; écarts de 2 h et 1 h avec 6 h |
| Durées du réseau 6 | 4 h et 9 h : `S2` | 20 ÷ 5 et 45 ÷ 5 ; écart de 2 h avec 6 h et de 1 h avec 8 h |
| Autres contraintes dans le réseau 4 | 0 | `S2` ne serait pas dans la plage, même sans la limite de dénivelé |
| Réseau 7 | distance et dénivelé, `S1` proposé | changer la distance permet `S1` ; accepter 1 500 m permet `S2` |
| Réseau 8 | dénivelé, aucune trace proche | accepter 1 500 m permet `S2` ; changer la distance ne suffit pas, car 1 500 > 1 000 pour les deux |
| Réseau 9 | dénivelé et difficulté, aucune trace proche | aucun changement ne suffit seul ; les deux ensemble permettent `S1` |
| Réseau 10 | trois contraintes, aucune trace proche | aucun changement ne suffit seul ; « dénivelé + difficulté » permet `S1` et « distance + dénivelé » permet `S2` : deux groupes de même taille |
| Durées du réseau 11 | 4 h et 7 h | 20 ÷ 5 et 35 ÷ 5 |
| Réseau 11 | niveau et dénivelé, `S1` proposé | changer de plage de durée permet `S1` ; accepter 1 500 m permet `S2` (7 h) |

## Ce que ce cas ne vérifie pas

- le dénivelé minimal nécessaire dans une suggestion, que la spec ne demande pas ;
- le choix entre plusieurs traces dans la plage, couvert par `CASE-TRAIL-42` et `CASE-TRAIL-51` ;
- la longueur ou la durée d'un aller-retour, couverte par `CASE-TRAIL-14` et `CASE-TRAIL-15` ;
- un départ hors référentiel, couvert par `CASE-TRAIL-39` pour la recherche départ → arrivée ;
- les alertes de la trace proche, qui suivent les règles du parcours proche de `CASE-TRAIL-50` ;
- l'affichage du résultat, couvert par `CASE-TRAIL-79`, et la formulation exacte des messages.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_17_trace_la_plus_proche_de_la_plage`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-17.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test construit les onze réseaux séparément.
- [ ] Le test compare la liste complète des contraintes de chaque résultat, sans dépendre de leur ordre.
- [ ] Le test distingue la trace proche d'une suggestion valide.
- [ ] Le test vérifie le sentier et sa longueur, ou sa durée dans les réseaux 5, 6 et 11.
- [ ] Les réseaux 1, 2, 5 et 6 vérifient des traces proches sous la plage et au-dessus.
- [ ] Le réseau 3 est refait avec les sentiers dans l'ordre inverse et donne toujours `S1`.
- [ ] Dans le réseau 4, seul le dénivelé accepté peut écarter `S2`.
- [ ] Les réseaux 8 à 10 ont un résultat explicite sans trace proche, et aucun tracé.
- [ ] Le réseau 10 prouve que tous les groupes de même taille sont pris en compte.
- [ ] Le test laisse le moteur calculer les durées, sans les fournir directement.
- [ ] Le test échoue si les traces sous la plage, ou celles au-dessus, sont volontairement ignorées.
- [ ] Le test échoue si le dénivelé accepté est volontairement ignoré pour la trace proche.
- [ ] Le test échoue si toutes les contraintes saisies sont volontairement toujours nommées.
- [ ] Le test échoue si la recherche s'arrête volontairement au premier changement, ou groupe de changements, qui suffit.
- [ ] Le test échoue si l'ordre des données reçues départage volontairement les traces.
- [ ] Le nom du test contient `CASE_TRAIL_17`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
