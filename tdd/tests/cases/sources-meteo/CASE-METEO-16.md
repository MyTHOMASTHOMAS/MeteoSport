# CASE-METEO-16 — Prévision de la zone à l'heure du passage

**Spécification :** `SPEC-METEO-04`
**Critère d'acceptation :** `AC-1` ; cas limites 1, 2 et 5
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

La météo d'un tronçon est celle de sa zone, à l'heure estimée du passage (`REQ-007`,
`R-03`), avec sa date de mise à jour (`REQ-104`). Entre deux heures, l'application
utilise celle qui a commencé : c'est un choix de l'équipe. Après minuit, elle
utilise la prévision du lendemain. Si cette règle casse, la météo d'un autre lieu,
d'une autre heure ou d'un autre jour peut cacher un danger.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 06h00, heure de La Réunion
Et ces prévisions horaires pour deux zones :
  | zone             | heure         | température | pluie | vent moyen | rafales |
  | Cirque de Mafate | 15/01 à 00h00 | 30 °C       | 9 mm  | 50 km/h    | 80 km/h |
  | Cirque de Mafate | 15/01 à 05h00 | 12 °C       | 7 mm  | 45 km/h    | 70 km/h |
  | Cirque de Mafate | 15/01 à 09h00 | 20 °C       | 1 mm  | 10 km/h    | 18 km/h |
  | Cirque de Mafate | 15/01 à 10h00 | 21 °C       | 2 mm  | 12 km/h    | 22 km/h |
  | Cirque de Mafate | 16/01 à 00h00 | 14 °C       | 3 mm  | 16 km/h    | 28 km/h |
  | La Possession    | 15/01 à 09h00 | 27 °C       | 0 mm  | 8 km/h     | 14 km/h |

Quand l'application établit la météo de ces passages, dans l'ordre
Alors elle utilise ces prévisions :
  | passage | zone             | du            | au            | prévision utilisée              |
  | 1       | Cirque de Mafate | 15/01 à 09h00 | 15/01 à 09h15 | Cirque de Mafate, 15/01 à 09h00 |
  | 2       | Cirque de Mafate | 15/01 à 09h20 | 15/01 à 09h40 | Cirque de Mafate, 15/01 à 09h00 |
  | 3       | La Possession    | 15/01 à 09h40 | 15/01 à 09h59 | La Possession, 15/01 à 09h00    |
  | 4       | Cirque de Mafate | 15/01 à 10h00 | 15/01 à 10h20 | Cirque de Mafate, 15/01 à 10h00 |
  | 5       | aucune           | 15/01 à 10h20 | 15/01 à 10h40 | aucune : météo indisponible     |
  | 6       | Cirque de Mafate | 16/01 à 00h20 | 16/01 à 00h40 | Cirque de Mafate, 16/01 à 00h00 |
Et chaque passage avec une prévision contient ses quatre mesures et l'ensoleillement fourni pour cette heure
Et il contient aussi le nom de la zone, l'heure de la prévision et sa date de mise à jour
Et le passage 5 ne contient ni valeur, ni nom de zone, ni date de mise à jour
Et son absence de zone est signalée
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 06h00 (La Réunion, UTC+4) |
| Fuseau du test | UTC ; les heures des prévisions sont fournies en UTC |
| Mise à jour des prévisions | « Cirque de Mafate » : 15/01 à 05h00 ; « La Possession » : 15/01 à 04h30 |
| Âge maximal des prévisions | 6 h (paramètre de test) |
| Durée d'une prévision | de son heure de début incluse à l'heure suivante, exclue |
| Heures de passage | fournies au calcul ; chaque passage reste dans une seule heure |
| Autres heures des deux zones | prévisions présentes, avec des valeurs toutes différentes de celles du tableau |
| Ensoleillement | valeur de test différente pour chaque zone et chaque heure |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Passages 1 et 2 | 20 °C, 1 mm, 10 et 18 km/h | 09h00 incluse ; 09h20 est dans l'heure commencée à 09h00 |
| Passage 3 | 27 °C, 0 mm, 8 et 14 km/h | même heure, mais zone « La Possession » ; 0 mm est une vraie valeur |
| Passage 4 | 21 °C, 2 mm, 12 et 22 km/h | une nouvelle heure commence à 10h00 |
| Passage 5 | aucune valeur | aucune zone |
| Passage 6 | 14 °C, 3 mm, 16 et 28 km/h | 00h00 du 16/01, et non du 15/01 |
| Passage 2 en UTC | 15/01 à 05h20 | 09h20 − 4 h ; la prévision de 05h00 à La Réunion n'est pas utilisée |
| Passage 6 en UTC | 15/01 à 20h20 | 00h20 le 16/01 − 4 h |
| Dates de mise à jour | 05h00 pour les passages 1, 2, 4 et 6 ; 04h30 pour le passage 3 | date de la zone utilisée |
| Âges des prévisions | 1 h et 1 h 30 : à jour | 06h00 − 05h00 et 06h00 − 04h30 ; ≤ 6 h |
| Passages avec une météo | 5 sur 6 | tous, sauf le passage 5 |

## Ce que ce cas ne vérifie pas

- le calcul des heures de passage, couvert par `CASE-CALC-04` ;
- la recherche de la zone, couverte par `CASE-METEO-07`, et la coupure entre deux zones, couverte par `CASE-METEO-39` ;
- le lien entre la recherche de zone et l'absence de météo, couvert par `CASE-METEO-10` ;
- l'aller-retour, couvert par `CASE-METEO-17` ;
- une heure hors de la période couverte, couverte par `CASE-METEO-18` ;
- un passage sur plusieurs heures ou qui finit à une heure exacte, couvert par `CASE-METEO-34` ;
- le nom du sentier et de la portion sans zone dans le message, couvert par `CASE-METEO-30`, et son affichage, couvert par `CASE-METEO-41` ;
- une heure de passage non estimable, couverte par `CASE-TRAIL-69` pour les règles et `CASE-CALC-39` pour le verdict.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_16_prevision_de_la_zone_a_l_heure_du_passage`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-16.test.ts

## Revue du test automatisé

- [ ] Le test s'exécute en UTC et utilise des dates complètes pour les passages et les prévisions.
- [ ] Toutes les prévisions sont fournies pour chaque passage.
- [ ] Le test vérifie les cinq mesures, la zone, l'heure et la date de mise à jour des passages avec une prévision.
- [ ] Les valeurs des autres heures et zones permettent de reconnaître une mauvaise prévision.
- [ ] Pour le passage 5, les valeurs absentes ne sont pas remplacées par 0.
- [ ] Le test échoue si l'heure la plus proche est volontairement utilisée pour le passage 2 ou 3.
- [ ] Le test échoue si la prévision de 09h00 est volontairement gardée pour le passage 4.
- [ ] Le test échoue si l'heure du départ est volontairement utilisée pour tous les passages.
- [ ] Le test échoue si une heure UTC est volontairement lue comme une heure de La Réunion.
- [ ] Le test échoue si le jour est volontairement ignoré pour le passage 6.
- [ ] Le test échoue si le passage 3 ou 5 utilise volontairement « Cirque de Mafate ».
- [ ] Le test échoue si une même date de mise à jour est volontairement utilisée pour les deux zones.
- [ ] Le nom du test contient `CASE_METEO_16`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
