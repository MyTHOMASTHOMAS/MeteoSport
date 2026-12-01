# CASE-METEO-43 — Dates et messages affichés avec le bon élément

**Spécification :** `SPEC-METEO-06`
**Critère d'acceptation :** `AC-1`, `AC-2`, `AC-4` et `AC-6` (interface) ; cas limites 2, 5, 6 et 10
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

L'écran affiche chaque date et chaque message avec le bon élément (`REQ-103`,
`REQ-104`, `R-07`). Pendant une panne, il affiche aussi la prévision ou la donnée
marine encore à jour reçue du serveur (`P-1`), avec un message de panne tant que
celle-ci n'est pas finie (`P-16`). Si cette règle casse, l'utilisateur peut prendre
une donnée ancienne ou absente pour une information actuelle.

## Cas

```gherkin
Étant donné un utilisateur connecté, le 15/01/2027 à 10h00, heure de La Réunion
Et ces informations reçues du serveur pour un itinéraire :
  | n° | information  | élément                        | valeur  | date                       | message             |
  | 1  | prévisions   | La Possession                  | 24 °C   | mise à jour, 15/01 à 09h00 | aucun               |
  | 2  | prévisions   | Cirque de Mafate               | 18 °C   | mise à jour, 15/01 à 07h00 | panne               |
  | 3  | prévisions   | Plaine des Cafres              | aucune  | mise à jour, 14/01 à 22h00 | indisponible        |
  | 4  | prévisions   | Côte Sud                       | aucune  | aucune                     | panne, indisponible |
  | 5  | prévisions   | Côte Est                       | 27 °C   | réception, 15/01 à 08h30   | aucun               |
  | 6  | vigilances   | Cirque de Mafate, Sentier Haut | aucune  | mise à jour, 14/01 à 20h00 | panne, indisponible |
  | 7  | points d'eau | La Possession → Mafate         | 1 point | mise à jour, 10/01 à 12h00 | aucun               |
Et ces informations reçues pour le « Spot Témoin » dans la zone « Côte Ouest » :
  | n° | information     | élément                 | valeur                     | date                       | message             |
  | 8  | données marines | Spot Témoin             | houle de 1,2 m             | mise à jour, 15/01 à 06h00 | panne               |
  | 9  | vigilances      | Côte Ouest, Spot Témoin | vigilance majeure (orange) | mise à jour, 15/01 à 09h00 | panne               |
  | 10 | prévisions      | Côte Ouest, Spot Témoin | aucune                     | aucune                     | panne, indisponible |
Et pour les points d'eau de « Sentier Témoin », seul sentier d'un second itinéraire : aucune valeur, date de mise à jour du 01/12/2026 à 09h00 et message d'indisponibilité

Quand l'utilisateur ouvre le premier itinéraire, puis le spot, puis le second itinéraire
Alors chaque information affiche sa valeur, si elle existe, avec son élément, sa date et ses messages
Et chaque date indique s'il s'agit d'une mise à jour ou d'une réception
Et les valeurs des n° 2, 8 et 9 restent affichées avec leur message de panne
Et les n° 3, 4, 6 et 10 et les points d'eau de « Sentier Témoin » n'affichent aucune valeur
Et les n° 4 et 10 n'affichent aucune date
Et aucune indication d'absence de vigilance n'est affichée pour les n° 6 et 9
Et chaque message nomme son élément, sans « ce secteur » ni « cette zone »
Et les informations n° 1, 5 et 7 n'affichent ni message de panne ni message d'indisponibilité
Et aucune valeur, date ou aucun message de l'écran précédent ne reste affiché
```

## Données

| Élément | Valeur |
|---|---:|
| Réponses du serveur | simulées ; les valeurs absentes ne sont pas remplacées par 0 |
| Dates envoyées par le serveur | en UTC ; les tableaux donnent l'heure de La Réunion (UTC+4) |
| Messages envoyés par le serveur | type, noms des éléments et mentions nécessaires ; l'écran ne calcule pas l'âge des données |
| Températures | prévision de la première heure de chaque passage ; les autres mesures et heures sont cohérentes |
| Tronçons du premier itinéraire | un par zone ; « Sentier Haut » dans « Cirque de Mafate » |
| Autres informations des pages | complètes et à jour |
| Passage entre les écrans | dans l'application, sans la recharger |
| Taille de l'écran | mobile, 360 px de large |
| Fuseau du test | UTC |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Informations vérifiées | 11 | 7 + 3 + 1 |
| Informations avec une valeur | 6 | n° 1, 2, 5, 7, 8 et 9 |
| Informations sans valeur | 5 | n° 3, 4, 6 et 10, et les points d'eau de « Sentier Témoin » |
| Informations avec une date | 9 | 11 − 2 (n° 4 et 10) |
| Dates de réception | 1 | n° 5 |
| Messages de panne | 6 | n° 2, 4, 6, 8, 9 et 10 |
| Messages d'indisponibilité | 5 | une fois pour chaque information sans valeur |
| Pannes avec une valeur encore à jour | 3 | n° 2, 8 et 9 |
| Absences de vigilance affichées | 0 | n° 6 et 9 |

## Ce que ce cas ne vérifie pas

- le choix des valeurs, dates et messages par le serveur, couvert par `CASE-METEO-25` à `CASE-METEO-30`, `CASE-METEO-44` et `CASE-METEO-46` ;
- l'affichage des états des sentiers, couvert par `CASE-TRAIL-68` ;
- l'affichage complet des prévisions sur 3 jours, couvert par `CASE-METEO-40`, et de la météo de chaque passage, couvert par `CASE-METEO-41` ;
- l'affichage d'une portion ou d'un spot sans zone : `CASE-METEO-41` couvre la portion ;
- la différence entre une panne et une absence de connexion, couverte par `CASE-METEO-31` ;
- l'avertissement `R-09`, dont les données sont couvertes par `CASE-CALC-19` et `CASE-CALC-38` ;
- l'ordre des messages, leur formulation exacte, les couleurs et les icônes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_43_dates_et_messages_avec_le_bon_element`
**Fichier :** web/tests/tests-composants/meteo/case-meteo-43.test.tsx

## Revue du test automatisé

- [ ] Le test utilise les écrans complets et leurs actions pour afficher les onze informations.
- [ ] Le test vérifie chaque valeur, date et message dans la partie de l'écran de son élément.
- [ ] Le test vérifie que les dates ne dépendent pas du fuseau de la machine.
- [ ] Le test vérifie les messages de panne et d'indisponibilité séparément, même dans une seule phrase.
- [ ] La différence entre mise à jour et réception est compréhensible sans les couleurs ni les icônes.
- [ ] Le test vérifie aussi l'absence de message, de date ou de valeur quand elle est attendue.
- [ ] Le test échoue si une valeur encore à jour est volontairement masquée pendant une panne.
- [ ] Le test échoue si le message de panne est volontairement absent quand une valeur est affichée.
- [ ] Le test échoue si la date de réception est volontairement présentée comme une date de mise à jour.
- [ ] Le test échoue si une date est volontairement inventée pour le n° 4 ou 10.
- [ ] Le test échoue si l'absence de vigilance est volontairement affichée pour le n° 6 ou 9.
- [ ] Le test échoue si un message est volontairement affiché avec une autre zone ou un autre spot.
- [ ] Le test échoue si les valeurs de l'écran précédent sont volontairement gardées.
- [ ] Le nom du test contient `CASE_METEO_43`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
