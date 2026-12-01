# CASE-TRAIL-45 — Règle évaluée avec la bonne zone et la bonne heure

**Spécification :** `SPEC-TRAIL-05`
**Critère d'acceptation :** `AC-8` ; cas limite 4
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Une règle utilise la prévision de la zone traversée, à l'heure estimée du passage,
à l'aller et au retour (`R-03`). Si la zone ou la prévision manque, la règle n'est
pas évaluable (`R-07`). Si cette règle casse, la météo d'un autre lieu ou d'une
autre heure peut cacher un danger.

## Cas

```gherkin
Étant donné « S1 » dans la zone 1 et « S2 » dans la zone 2, deux sentiers du panel
Et leur règle « pluie forte », déclenchée au-delà de 10 mm/h
Et ces passages :
  | sentier | aller             | retour            |
  | S1      | de 09h10 à 09h50  | de 12h10 à 12h50  |
  | S2      | de 10h10 à 10h50  | de 11h10 à 11h50  |
Et une pluie prévue de 2 mm/h dans les deux zones, de 09h00 à 12h59
Et ces changements, testés séparément :
  | n° | changement                                                                  |
  | 1  | zone 1 à 09h00 : 12 mm/h                                                    |
  | 2  | zone 1 à 12h00 : 12 mm/h                                                    |
  | 3  | zone 1 à 10h00 et 11h00, zone 2 à 09h00 et 12h00 : 12 mm/h                  |
  | 4  | S2 n'est rattaché à aucune zone ; zone 2 à 10h00 et 11h00 : 12 mm/h          |
  | 5  | zone 2 à 11h00 : prévision indisponible                                     |
  | 6  | zone 1 à 09h00 : 12 mm/h ; zone 1 à 12h00 : prévision indisponible           |
  | 7  | aller sur S1 de 09h30 à 10h30, puis sur S2 de 10h40 à 10h55 ; zone 1 à 10h00 : 12 mm/h |

Quand l'application évalue la règle de chaque sentier
Alors les résultats sont :
  | n° | règle de S1           | règle de S2                      |
  | 1  | déclenchée (aller)    | non déclenchée                   |
  | 2  | déclenchée (retour)   | non déclenchée                   |
  | 3  | non déclenchée        | non déclenchée                   |
  | 4  | non déclenchée        | non évaluable (aller et retour)  |
  | 5  | non déclenchée        | non évaluable (retour)           |
  | 6  | déclenchée (aller)    | non déclenchée                   |
  | 7  | déclenchée (aller)    | non déclenchée                   |
Et chaque sentier dont la règle est déclenchée est désactivé
Et aucun autre sentier n'est désactivé
```

## Données

| Élément | Valeur |
|---|---:|
| Date des passages | 15/01/2027 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Instant du calcul | 15/01/2027 à 07h00 |
| Prévisions | valeurs horaires mises à jour à 05h00, valables jusqu'au début de l'heure suivante |
| Âge maximal des prévisions | 6 h (paramètre de test) |
| Zones 1 et 2 | voisines, avec des prévisions différentes |
| Temps entre les passages sur `S1` et `S2` | sentiers sans règle, non évalués dans ce cas |
| États reçus | « ouvert » pour les deux sentiers, à jour ; aucun forçage |
| Règle « pluie forte » | règle de test marquée comme validée pour les deux sentiers |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Prévisions utilisées pour `S1`, situations 1 à 6 | zone 1 à 09h00 et 12h00 | une heure par passage |
| Prévisions utilisées pour `S2`, sauf la situation 4 | zone 2 à 10h00 et 11h00 | une heure par passage |
| Situations 1 et 2 | `S1` désactivé | 12 > 10 mm/h à l'aller, puis au retour |
| Situation 3 | aucun sentier désactivé | les valeurs de 12 mm/h concernent une autre zone ou une autre heure de passage |
| Situation 4 | règle de `S2` non évaluable | sans zone, la prévision de la zone voisine n'est jamais utilisée |
| Situation 5 | règle de `S2` non évaluable | la valeur du retour manque et l'aller ne déclenche rien |
| Situation 6 | `S1` désactivé | 12 > 10 mm/h à l'aller suffit, même si la valeur du retour manque |
| Situation 7 | `S1` désactivé | le passage couvre aussi l'heure commençant à 10h00, avec 12 > 10 mm/h |
| Passages de 09h10 et 12h10 en UTC | 05h10 et 08h10 | heures de La Réunion − 4 h |

## Ce que ce cas ne vérifie pas

- le rattachement d'un sentier à une zone, couvert par `CASE-METEO-07`, et l'absence d'emprunt à une zone voisine pour la météo, couverte par `CASE-METEO-10` ;
- la météo affichée à chaque passage, couverte par `CASE-METEO-16` et `CASE-METEO-17` ;
- les heures de passage, couvertes par `CASE-CALC-04` ;
- une heure de passage non estimable, couverte par `CASE-TRAIL-69` ;
- le message affiché quand une règle n'est pas évaluable, couvert par `CASE-TRAIL-21` ;
- une règle qui désigne elle-même une zone : cette option est à valider à la recette ;
- un passage qui se termine exactement au début d'une nouvelle heure.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_45_regle_avec_la_zone_et_l_heure_du_passage`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-45.test.ts

## Revue du test automatisé

- [ ] Le test s'exécute en UTC et appelle le moteur sans base, réseau ni horloge réelle.
- [ ] Le test fournit les passages, les zones et toutes les prévisions ; il ne choisit pas à l'avance la valeur à utiliser.
- [ ] Le test repart des mêmes valeurs avant chacune des sept situations.
- [ ] Le test vérifie les règles des deux sentiers, le passage concerné et le statut désactivé ou non.
- [ ] La situation 3 contient des valeurs dangereuses seulement pour de mauvaises combinaisons de zone et d'heure.
- [ ] Dans les situations 4 à 6, les informations manquantes sont absentes ; elles ne sont pas remplacées par 0.
- [ ] La situation 6 prouve qu'une règle déclenchée à un passage n'est pas annulée par une donnée manquante à l'autre.
- [ ] Le test échoue si la prévision d'une autre zone ou d'une autre heure est volontairement utilisée.
- [ ] Le test échoue si seule l'heure d'entrée sur le sentier est volontairement utilisée.
- [ ] Le test échoue si le retour est volontairement ignoré.
- [ ] Le test échoue si une donnée manquante est volontairement considérée comme non dangereuse.
- [ ] Le test échoue si les heures sont volontairement lues en UTC.
- [ ] Le nom du test contient `CASE_TRAIL_45`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
