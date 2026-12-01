# CASE-METEO-13 — Heure ou valeur manquante signalée, sans être calculée

**Spécification :** `SPEC-METEO-03`
**Critère d'acceptation :** `AC-3` ; cas limite 1 (et `SPEC-METEO-06`, cas limite 3)
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Si une heure n'est pas couverte ou si une valeur manque, l'application l'indique
sans la calculer à partir des autres heures (`REQ-103`, `R-07`). La synthèse du jour
utilise seulement les valeurs reçues et est indiquée comme partielle (`P-8`). Si
cette règle casse, une valeur inventée ou un total incomplet peut cacher un danger.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 00h10, heure de La Réunion
Et des prévisions à jour avec, à chaque heure du 15/01 au 17/01 :
  | température | pluie  | vent moyen | rafales |
  | 20 °C       | 0,5 mm | 10 km/h    | 20 km/h |
Et ces changements, testés séparément :
  | n° | jour  | changement                                            |
  | 1  | 17/01 | 24 °C à 17h00, puis aucune prévision de 18h00 à 23h00 |
  | 2  | 17/01 | aucune prévision pour tout le jour                    |
  | 3  | 16/01 | pluie absente à 10h00 ; 2 mm à 09h00 et 4 mm à 11h00  |
  | 4  | 16/01 | rafales absentes pour tout le jour                    |
  | 5  | 15/01 | 0 mm de pluie à chaque heure                          |

Quand l'application prépare les deux vues pour chaque changement
Alors, dans la vue horaire du jour concerné :
  | n° | données indisponibles                                        |
  | 1  | toutes les mesures, de 18h00 à 23h00                         |
  | 2  | toutes les mesures, de 00h00 à 23h00                         |
  | 3  | la pluie à 10h00 ; les autres mesures sont gardées           |
  | 4  | les rafales à chaque heure ; les autres mesures sont gardées |
  | 5  | aucune ; la pluie vaut bien 0 mm                             |
Et la synthèse du jour concerné est :
  | n° | température minimale | température maximale | pluie totale | vent moyen maximal | rafales maximales | partielle |
  | 1  | 20 °C                | 24 °C                | 9 mm         | 10 km/h            | 20 km/h           | oui       |
  | 2  | indisponible         | indisponible         | indisponible | indisponible       | indisponible      | oui       |
  | 3  | 20 °C                | 20 °C                | 16,5 mm      | 10 km/h            | 20 km/h           | oui       |
  | 4  | 20 °C                | 20 °C                | 12 mm        | 10 km/h            | indisponible      | oui       |
  | 5  | 20 °C                | 20 °C                | 0 mm         | 10 km/h            | 20 km/h           | non       |
Et chaque vue horaire contient toujours les 24 heures des trois jours
Et pour chaque changement, les deux autres jours restent complets et leur synthèse n'est pas partielle
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 00h10 (La Réunion, UTC+4) |
| Mise à jour des prévisions | 15/01/2027 à 00h00, avec un âge maximal de 6 h |
| Ensoleillement | présent dans les prévisions, sauf aux heures non couvertes ; il n'entre pas dans la synthèse |
| Heure non couverte | absente des données reçues |
| Valeur absente | l'heure existe, mais cette mesure n'a pas de valeur |
| Données de départ | remises à leur état complet avant chaque changement |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| N° 1, heures indisponibles | 6 | de 18h00 à 23h00 |
| N° 1, pluie totale | 9 mm | 18 × 0,5, de 00h00 à 17h00 |
| N° 1, température maximale | 24 °C | valeur reçue à 17h00, sans être répétée ensuite |
| N° 2, heures et mesures de synthèse indisponibles | 24 et 5 | aucune valeur reçue |
| N° 3, pluie totale | 16,5 mm | (21 × 0,5) + 2 + 4 ; l'heure de 10h00 n'est pas comptée |
| N° 3, total si 10h00 était calculé | 19,5 mm : refusé | 16,5 + ((2 + 4) ÷ 2) |
| N° 4, pluie totale | 12 mm | 24 × 0,5 ; l'absence de rafales ne change pas la pluie |
| N° 5, pluie totale | 0 mm | 24 × 0 ; aucune valeur ne manque |
| Synthèses partielles | 4 sur 15 | une pour chaque changement de 1 à 4 ; 5 changements × 3 jours |
| Heures par changement | 72 | 3 × 24, même si une heure n'est pas couverte |

## Ce que ce cas ne vérifie pas

- les prévisions complètes, couvertes par `CASE-METEO-11` ;
- les heures passées d'aujourd'hui, qui ne rendent pas la synthèse partielle, couvertes par `CASE-METEO-14` ;
- la météo indisponible à l'heure d'un passage, couverte par `CASE-METEO-18` ;
- des prévisions périmées, couvertes par `CASE-METEO-26`, ou une source en panne, couverte par `CASE-METEO-27` ;
- une heure manquante dans l'historique des pluies, couverte par `CASE-METEO-21` ;
- l'affichage des valeurs indisponibles et de la synthèse partielle, couvert par `CASE-METEO-40` ;
- la formulation exacte des messages.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_13_heure_ou_valeur_manquante`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-13.test.ts

## Revue du test automatisé

- [ ] Le test repart des prévisions complètes avant chaque changement.
- [ ] Le test vérifie chaque mesure des 72 heures, et pas seulement la synthèse.
- [ ] Une valeur indisponible est différente de 0 dans les deux vues.
- [ ] Pour le changement 3, les autres mesures de 10h00 sont vérifiées.
- [ ] Le test vérifie que les deux autres jours ne changent pas.
- [ ] Le test échoue si la dernière valeur reçue est volontairement répétée pour les heures non couvertes.
- [ ] Le test échoue si la pluie de 10h00 est volontairement calculée avec les heures voisines ou remplacée par 0.
- [ ] Le test échoue si une synthèse avec une valeur manquante n'est volontairement pas indiquée comme partielle.
- [ ] Le test échoue si une mesure absente rend volontairement toute l'heure indisponible.
- [ ] Le test échoue si une journée sans pluie est volontairement considérée comme incomplète.
- [ ] Le test échoue si une heure non couverte est volontairement retirée de la vue.
- [ ] Le nom du test contient `CASE_METEO_13`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
