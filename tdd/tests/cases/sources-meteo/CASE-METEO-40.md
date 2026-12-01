# CASE-METEO-40 — Écran des prévisions sur 3 jours

**Spécification :** `SPEC-METEO-03`
**Critère d'acceptation :** `AC-1` et `AC-3` (interface) ; cas limite 1
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'utilisateur peut consulter les trois jours, heure par heure et par jour, avec la
date de mise à jour de chaque zone (`REQ-031`, `REQ-104`). L'écran montre les
valeurs indisponibles, les synthèses partielles et l'heure de début de la synthèse
d'aujourd'hui (`R-07`, `P-8`). Si cette règle casse, une valeur manquante peut
ressembler à un zéro, ou une synthèse incomplète peut sembler complète.

## Cas

```gherkin
Étant donné un utilisateur connecté, le 15/01/2027 à 22h10, heure de La Réunion
Et ces prévisions reçues du serveur pour deux zones de son itinéraire :
  | zone             | mise à jour   | jour         | heures fournies  | données indisponibles  |
  | Cirque de Mafate | 15/01 à 20h00 | aujourd'hui  | de 22h00 à 23h00 | aucune                 |
  | Cirque de Mafate | 15/01 à 20h00 | demain       | de 00h00 à 23h00 | la pluie à 10h00       |
  | Cirque de Mafate | 15/01 à 20h00 | après-demain | de 00h00 à 23h00 | tout, de 18h00 à 23h00 |
  | La Possession    | 15/01 à 21h00 | aujourd'hui  | de 22h00 à 23h00 | aucune                 |
  | La Possession    | 15/01 à 21h00 | demain       | de 00h00 à 23h00 | aucune                 |
  | La Possession    | 15/01 à 21h00 | après-demain | de 00h00 à 23h00 | aucune                 |
Et ces synthèses reçues du serveur :
  | zone             | jour         | températures | pluie | vent moyen maximal | rafales maximales | début | partielle |
  | Cirque de Mafate | aujourd'hui  | 20 à 21 °C   | 0 mm  | 10 km/h            | 20 km/h           | 22h00 | non       |
  | Cirque de Mafate | demain       | 18 à 27 °C   | 6 mm  | 30 km/h            | 50 km/h           | 00h00 | oui       |
  | Cirque de Mafate | après-demain | 17 à 24 °C   | 9 mm  | 10 km/h            | 20 km/h           | 00h00 | oui       |
  | La Possession    | aujourd'hui  | 24 à 25 °C   | 0 mm  | 8 km/h             | 15 km/h           | 22h00 | non       |
  | La Possession    | demain       | 22 à 30 °C   | 2 mm  | 20 km/h            | 35 km/h           | 00h00 | non       |
  | La Possession    | après-demain | 22 à 29 °C   | 0 mm  | 15 km/h            | 25 km/h           | 00h00 | non       |

# Vue heure par heure
Quand il ouvre les prévisions de l'itinéraire et affiche chaque zone et chaque jour, heure par heure
Alors les heures affichées sont celles fournies par le serveur, avec leurs valeurs
Et les données indisponibles sont signalées à l'heure concernée, sans valeur
Et les autres valeurs de 10h00 demain, pour « Cirque de Mafate », restent affichées
Et chaque pluie fournie à 0 mm est affichée « 0 mm »

# Vue par jour
Quand il affiche chaque zone et chaque jour dans la vue par jour
Alors les valeurs sont celles de la synthèse reçue
Et seules les synthèses de « Cirque de Mafate » pour demain et après-demain sont indiquées comme partielles
Et seules les synthèses d'aujourd'hui indiquent qu'elles commencent à 22h00

# Zone et date
Et dans les deux vues, chaque zone est affichée avec son nom et sa propre date de mise à jour
Et ses valeurs ne sont jamais affichées avec le nom ou la date de l'autre zone

# Spot
Quand il ouvre la page d'un spot situé dans « Cirque de Mafate »
Alors les deux vues des trois jours affichent les mêmes informations que pour cette zone dans l'itinéraire
```

## Données

| Élément | Valeur |
|---|---:|
| Réponses du serveur | simulées ; les réponses du spot contiennent les mêmes prévisions que « Cirque de Mafate » |
| Dates des jours | 15/01, 16/01 et 17/01/2027 |
| Mesures de la vue horaire | température, pluie, vent moyen, rafales et ensoleillement |
| Ensoleillement | valeur et unité de test, fournies par le serveur simulé ; la mesure réelle dépend de la source choisie |
| Valeurs horaires | définies dans le test et différentes pour chaque zone, jour et heure, sauf les pluies à 0 mm |
| Synthèses | fournies par le serveur simulé ; certaines valeurs sont volontairement différentes de celles que donnerait un calcul avec les valeurs horaires |
| Vues | « Heure par heure » et « Par jour » |
| Données marines du spot | absentes de ce test |
| Taille de l'écran | mobile, 360 px de large |
| Fuseau du test | UTC |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Heures par zone | 50 | 2 + 24 + 24 |
| Heures pour l'itinéraire | 100 | 2 zones × 50 |
| Heures pour le spot | 50 | une zone |
| Valeurs indisponibles pour « Cirque de Mafate » | 31 | 1 pluie + (6 heures × 5 mesures) |
| Valeurs indisponibles pour « La Possession » | 0 | toutes les valeurs sont fournies |
| Synthèses pour l'itinéraire | 6, dont 2 partielles | 2 zones × 3 jours ; demain et après-demain pour « Cirque de Mafate » |
| Synthèses pour le spot | 3, dont 2 partielles | les mêmes que pour « Cirque de Mafate » |
| Synthèses avec « à partir de 22h00 » | 2 pour l'itinéraire, 1 pour le spot | seulement aujourd'hui |
| Dates affichées | 15/01 à 20h00 et 15/01 à 21h00 | dates de « Cirque de Mafate » et de « La Possession », en heure de La Réunion |

## Ce que ce cas ne vérifie pas

- la préparation des vues et des synthèses, couverte par `CASE-METEO-11` et `CASE-METEO-13` ;
- le choix des heures et de l'heure de début, couvert par `CASE-METEO-14`, et le changement de jour, couvert par `CASE-METEO-15` ;
- le choix des zones, couvert par `CASE-METEO-12` ;
- l'affichage de la météo à chaque passage, couvert par `CASE-METEO-41` ;
- l'affichage d'une panne ou de prévisions périmées, couvert par `CASE-METEO-43` ;
- les données marines, les vigilances et les alertes d'un spot ; leurs données sont couvertes par `CASE-PECHE-03` ;
- la formulation exacte des textes, les couleurs et les icônes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_40_ecran_des_previsions_sur_trois_jours`
**Fichier :** web/tests/tests-composants/meteo/case-meteo-40.test.tsx

## Revue du test automatisé

- [ ] Le test utilise les actions de l'écran pour changer de zone, de jour et de vue.
- [ ] Le test vérifie les heures et les mesures de chaque combinaison, et pas seulement de la première.
- [ ] Le test vérifie les valeurs des synthèses, la mention « partielle » et l'heure de début.
- [ ] Chaque valeur est vérifiée avec son heure, sa mesure, son jour et sa zone.
- [ ] Les valeurs indisponibles sont compréhensibles sans les couleurs ni les icônes.
- [ ] Le test vérifie que les dates affichées ne dépendent pas du fuseau de la machine.
- [ ] Le test échoue si l'écran recalcule volontairement une synthèse au lieu d'afficher celle du serveur.
- [ ] Le test échoue si une valeur absente est volontairement affichée « 0 ».
- [ ] Le test échoue si une pluie de 0 mm est volontairement affichée comme indisponible.
- [ ] Le test échoue si la mention « partielle » est volontairement absente ou affichée pour les six synthèses.
- [ ] Le test échoue si l'heure de début est volontairement absente pour aujourd'hui.
- [ ] Le test échoue si les données de l'ancienne zone restent volontairement affichées après un changement.
- [ ] Le test échoue si l'une des deux vues est volontairement absente de la page du spot.
- [ ] Le nom du test contient `CASE_METEO_40`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
