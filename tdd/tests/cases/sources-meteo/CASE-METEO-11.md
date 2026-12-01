# CASE-METEO-11 — Prévisions sur 3 jours, heure par heure et par jour

**Spécification :** `SPEC-METEO-03`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'application prépare les prévisions d'aujourd'hui, de demain et d'après-demain,
heure par heure et par jour (`REQ-031`, `R-18`). Les jours suivent l'heure de La
Réunion. Le contenu de la synthèse par jour est une décision de l'équipe (`P-8`). Si
cette règle casse, un jour peut manquer ou contenir des valeurs d'un autre jour.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 00h10, heure de La Réunion
Et les prévisions horaires d'une zone, du 14/01 à 23h00 au 18/01 à 00h00
Et ces valeurs, en heure de La Réunion :
  | jour  | mesure      | à 00h00 | à 23h00 | aux autres heures    |
  | 15/01 | température | 19 °C   | 28 °C   | 22 °C                |
  | 15/01 | pluie       | 1 mm    | 2,5 mm  | 0 mm                 |
  | 15/01 | vent moyen  | 25 km/h | 10 km/h | 10 km/h              |
  | 15/01 | rafales     | 20 km/h | 20 km/h | 45 à 16h00, sinon 20 |
  | 16/01 | température | 17 °C   | 27 °C   | 21 °C                |
  | 16/01 | pluie       | 0 mm    | 0 mm    | 0 mm                 |
  | 16/01 | vent moyen  | 15 km/h | 30 km/h | 15 km/h              |
  | 16/01 | rafales     | 30 km/h | 30 km/h | 50 à 10h00, sinon 30 |
  | 17/01 | température | 18 °C   | 26 °C   | 20 °C                |
  | 17/01 | pluie       | 0,5 mm  | 0,5 mm  | 0,5 mm               |
  | 17/01 | vent moyen  | 5 km/h  | 5 km/h  | 5 km/h               |
  | 17/01 | rafales     | 12 km/h | 12 km/h | 12 km/h              |
Et le 14/01 à 23h00 et le 18/01 à 00h00 : 50 °C, 100 mm, vent moyen de 200 km/h et rafales de 300 km/h

Quand l'application prépare les prévisions
Alors elles contiennent seulement aujourd'hui (15/01), demain (16/01) et après-demain (17/01)
Et la vue horaire contient les 24 heures de chaque jour, de 00h00 à 23h00, dans l'ordre
Et chaque heure contient la température, la pluie, le vent moyen, les rafales et l'ensoleillement fournis pour cette heure
Et la synthèse de chaque jour est :
  | jour  | température minimale | température maximale | pluie totale | vent moyen maximal | rafales maximales |
  | 15/01 | 19 °C                | 28 °C                | 3,5 mm       | 25 km/h            | 45 km/h           |
  | 16/01 | 17 °C                | 27 °C                | 0 mm         | 30 km/h            | 50 km/h           |
  | 17/01 | 18 °C                | 26 °C                | 12 mm        | 5 km/h             | 12 km/h           |
Et aucune synthèse n'est indiquée comme partielle

Quand les prévisions horaires sont fournies dans l'ordre inverse
Alors les deux vues restent identiques
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 00h10 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Valeurs horaires reçues | 74, toutes complètes, datées en UTC |
| Ensoleillement | valeur de test de 0 à 23, égale à l'heure de La Réunion ; l'unité dépend de la source choisie |
| Contenu de la synthèse | températures minimale et maximale, pluie totale, vent moyen maximal et rafales maximales (`P-8`) |
| Mise à jour des prévisions | 15/01/2027 à 00h00, avec un âge maximal de 6 h |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Période utilisée en UTC | du 14/01 à 20h00 au 17/01 à 19h00 | du 15/01 à 00h00 au 17/01 à 23h00, moins 4 h |
| Heures affichées | 72 | 3 × 24 |
| Heures reçues, mais non affichées | 2 | 74 − 72 : le 14/01 à 23h00 et le 18/01 à 00h00 |
| Pluie du 15/01 | 3,5 mm | 1 + 2,5 |
| Pluie du 16/01 | 0 mm | 24 × 0 : c'est une vraie valeur, et non une valeur absente |
| Pluie du 17/01 | 12 mm | 24 × 0,5 |
| Températures | 19 et 28 °C ; 17 et 27 °C ; 18 et 26 °C | valeurs de 00h00 et de 23h00 de chaque jour |
| Vent moyen maximal | 25, 30 et 5 km/h | le 15/01 à 00h00 ; le 16/01 à 23h00 ; valeur constante le 17/01 |
| Rafales maximales | 45, 50 et 12 km/h | le 15/01 à 16h00 ; le 16/01 à 10h00 ; valeur constante le 17/01 |
| Synthèses partielles | 0 sur 3 | aucune valeur ne manque |

## Ce que ce cas ne vérifie pas

- les zones d'un itinéraire ou d'un spot et la date de mise à jour, couvertes par `CASE-METEO-12` ;
- les heures ou valeurs manquantes, couvertes par `CASE-METEO-13` ;
- les heures passées d'aujourd'hui, couvertes par `CASE-METEO-14` ;
- le changement de jour, couvert par `CASE-METEO-15` ;
- l'affichage des deux vues, couvert par `CASE-METEO-40` ;
- les prévisions affichées sur la page d'un spot, dont les données marines, couvertes par `CASE-PECHE-03` ;
- l'unité et la synthèse de l'ensoleillement, qui dépendent de la source choisie.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_11_previsions_trois_jours_par_heure_et_par_jour`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-11.test.ts

## Revue du test automatisé

- [ ] Le test s'exécute en UTC et utilise l'horloge injectée.
- [ ] Le test vérifie la date, l'heure et les cinq mesures des 72 heures.
- [ ] Le test vérifie les cinq valeurs de synthèse pour chacun des trois jours.
- [ ] La pluie de 0 mm est bien présente le 16/01 dans les deux vues.
- [ ] Le calcul dans l'ordre inverse ne réutilise pas le premier résultat.
- [ ] Le test échoue si les jours sont volontairement découpés en UTC.
- [ ] Le test échoue si une valeur du 14/01 ou du 18/01 est volontairement utilisée.
- [ ] Le test échoue si l'heure de 00h00 ou de 23h00 est volontairement oubliée.
- [ ] Le test échoue si la pluie est volontairement remplacée par une moyenne ou un maximum.
- [ ] Le test échoue si le vent moyen et les rafales sont volontairement confondus.
- [ ] Le nom du test contient `CASE_METEO_11`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
