# CASE-METEO-23 — Début de l'historique et donnée la plus récente

**Spécification :** `SPEC-METEO-05`
**Critère d'acceptation :** `AC-5` ; cas limites 2 et 3
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Après la mise en service, le cumul reste indisponible tant que l'historique ne
couvre pas toute la période demandée (`R-07`, `R-10`). Pour une même heure,
l'application garde seulement la donnée la plus récente, selon sa date de mise à
jour (`P-11`). Si cette règle casse, un cumul incomplet peut sembler complet, ou une
ancienne réponse reçue en retard peut remplacer une donnée plus récente.

## Cas

```gherkin
# Début de l'historique
Étant donné la zone « Z1 », sans historique avant le 14/01/2027 à 10h00
Et une collecte réussie à 10h05, puis toutes les heures jusqu'au 15/01 à 09h05
Et une pluie de 0,5 mm reçue à chaque heure, avec une mise à jour à la dernière heure exacte
Quand on demande ces cumuls pour « Z1 », dans l'ordre du temps
Alors les résultats sont :
  | horloge       | durée | cumul        |
  | 14/01 à 10h30 | 1 h   | indisponible |
  | 14/01 à 11h00 | 1 h   | 0,5 mm       |
  | 14/01 à 12h59 | 3 h   | indisponible |
  | 14/01 à 13h00 | 3 h   | 1,5 mm       |
  | 15/01 à 09h59 | 24 h  | indisponible |
  | 15/01 à 10h00 | 24 h  | 12 mm        |

# Plusieurs réponses pour la même heure
Étant donné, dans chaque situation, une base vide et deux réponses pour l'heure du 15/01 à 09h00 :
  | n° | réponse | reçue à | date de mise à jour fournie | pluie |
  | 1  | 1       | 08h05   | 08h00                       | 2 mm  |
  | 1  | 2       | 09h05   | 09h00                       | 5 mm  |
  | 2  | 1       | 09h05   | 09h00                       | 5 mm  |
  | 2  | 2       | 09h20   | 08h00                       | 2 mm  |
  | 3  | 1       | 09h05   | 09h00                       | 5 mm  |
  | 3  | 2       | 09h20   | 09h00                       | 6 mm  |
  | 4  | 1       | 08h05   | aucune                      | 2 mm  |
  | 4  | 2       | 09h05   | aucune                      | 5 mm  |
  | 5  | 1       | 09h05   | aucune                      | 5 mm  |
  | 5  | 2       | 09h20   | 09h00                       | 6 mm  |
  | 6  | 1       | 09h05   | aucune                      | 5 mm  |
  | 6  | 2       | 09h20   | 09h10                       | 6 mm  |
Quand les deux réponses sont enregistrées dans cet ordre
Et qu'on demande le cumul d'une heure pour « Z1 » à 10h00
Alors une seule pluie est gardée pour 09h00, avec cette date et ce cumul :
  | n° | date gardée | cumul |
  | 1  | 09h00       | 5 mm  |
  | 2  | 09h00       | 5 mm  |
  | 3  | 09h00       | 6 mm  |
  | 4  | 09h05       | 5 mm  |
  | 5  | 09h05       | 5 mm  |
  | 6  | 09h10       | 6 mm  |
```

## Données

| Élément | Valeur |
|---|---:|
| Dates et heures | heure de La Réunion (UTC+4), avec l'horloge injectée |
| Fuseau du test | UTC |
| Contenu des collectes de la première partie | l'heure de la mise à jour et les trois suivantes, sans heure passée |
| Réponses de la seconde partie | elles contiennent seulement l'heure du 15/01 à 09h00 ; l'heure d'envoi de la demande ne compte pas |
| Réception des réponses de la seconde partie | simulée par le test, en passant par l'enregistrement normal des prévisions |
| Âge maximal des prévisions | 6 h (paramètre de test) |
| Durée de conservation | 72 h (paramètre de test) ; aucune suppression pendant le test |
| Base de données | PostgreSQL (`db-test`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| 14/01 à 10h30, 1 h | indisponible | il manque l'heure de 09h00 ; celle de 10h00 n'est pas terminée |
| 14/01 à 11h00, 1 h | 0,5 mm | heure de 10h00 |
| 14/01 à 12h59, 3 h | indisponible | heures de 09h00 à 11h00 ; celle de 09h00 manque |
| 14/01 à 13h00, 3 h | 1,5 mm | heures de 10h00 à 12h00 : 3 × 0,5 |
| 15/01 à 09h59, 24 h | indisponible | la période commence le 14/01 à 09h00, qui manque |
| 15/01 à 10h00, 24 h | 12 mm | du 14/01 à 10h00 au 15/01 à 09h00 : 24 × 0,5 |
| N° 1 | 5 mm | 09h00 est plus récent que 08h00 |
| N° 2 | 5 mm | la seconde réponse, reçue en retard, est plus ancienne |
| N° 3 | 6 mm | dates identiques : la dernière reçue est gardée |
| N° 4 | 5 mm | réception à 09h05, après 08h05 |
| N° 5 | 5 mm | réception de la première à 09h05, plus récente que 09h00 |
| N° 6 | 6 mm | 09h10 est plus récent que 09h05 |
| Pluies gardées pour 09h00 | 1 dans chaque situation | une seule valeur par zone et par heure |

## Ce que ce cas ne vérifie pas

- l'enregistrement de plusieurs zones et heures, couvert par `CASE-METEO-19` ;
- le calcul complet d'un cumul, couvert par `CASE-METEO-20` ;
- une heure absente au milieu de l'historique ou une prévision trop ancienne, couvertes par `CASE-METEO-21` ;
- la date de réception affichée à l'utilisateur, couverte par `CASE-METEO-43` et `CASE-METEO-44` ;
- la fréquence des appels, couverte par `CASE-METEO-05` ;
- deux réponses enregistrées exactement au même moment ;
- le début de l'historique d'une nouvelle zone qui en remplace une autre, couvert par `CASE-METEO-42`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_23_debut_et_donnee_la_plus_recente`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-23.test.ts

## Revue du test automatisé

- [ ] Le test avance l'horloge injectée et utilise une source simulée, sans attente réelle.
- [ ] La première partie passe par le service de collecte et commence avec une base vide.
- [ ] Dans la seconde partie, chaque situation commence avec une base vide.
- [ ] Le test contrôle l'heure de réception et la date fournie séparément.
- [ ] Le test vérifie le cumul, la date gardée et le nombre de lignes pour l'heure de 09h00.
- [ ] Les réponses passent par l'enregistrement normal ; le test ne choisit pas lui-même la bonne valeur.
- [ ] Le test échoue si les heures avant la mise en service sont volontairement remplies avec 0 mm.
- [ ] Le test échoue si un cumul partiel est volontairement donné à 12h59 ou à 09h59.
- [ ] Le test échoue si la dernière réponse reçue est volontairement toujours gardée (n° 2 et 5).
- [ ] Le test échoue si la première réponse est volontairement gardée quand les dates sont identiques.
- [ ] Le test échoue si la date de réception est volontairement ignorée quand la source ne fournit pas de date.
- [ ] Le test échoue si les pluies des deux réponses sont volontairement additionnées.
- [ ] Le nom du test contient `CASE_METEO_23`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
