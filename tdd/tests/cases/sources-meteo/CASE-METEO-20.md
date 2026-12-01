# CASE-METEO-20 — Cumul exact sur les heures terminées

**Spécification :** `SPEC-METEO-05`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Le cumul de pluie additionne toutes les heures de la période demandée, pour une
seule zone (`R-10`). Par décision de l'équipe, cette période contient seulement les
dernières heures terminées (`P-10`). Si cette règle casse, une règle de sécurité ou
la clarté de l'eau peut utiliser un cumul trop faible ou trop élevé.

## Cas

```gherkin
Étant donné l'historique de la zone « Z1 », du 13/01/2027 à 09h00 au 15/01/2027 à 11h00
Et ces pluies à ces heures de début, et 0 mm à toutes les autres heures :
  | heure         | pluie  |
  | 13/01 à 09h00 | 60 mm  |
  | 13/01 à 10h00 | 5 mm   |
  | 14/01 à 09h00 | 40 mm  |
  | 14/01 à 10h00 | 4 mm   |
  | 14/01 à 18h00 | 1,5 mm |
  | 14/01 à 23h00 | 0,5 mm |
  | 15/01 à 07h00 | 1 mm   |
  | 15/01 à 08h00 | 2 mm   |
  | 15/01 à 09h00 | 3 mm   |
  | 15/01 à 10h00 | 30 mm  |
  | 15/01 à 11h00 | 20 mm  |
Et l'historique de la zone « Z2 », avec 5 mm à chaque heure de la même période

Quand on demande ces cumuls, séparément
Alors les résultats et les périodes sont :
  | n° | zone | horloge       | durée | début de la période | fin de la période | cumul  |
  | 1  | Z1   | 15/01 à 10h40 | 1 h   | 15/01 à 09h00       | 15/01 à 10h00     | 3 mm   |
  | 2  | Z1   | 15/01 à 10h40 | 3 h   | 15/01 à 07h00       | 15/01 à 10h00     | 6 mm   |
  | 3  | Z1   | 15/01 à 10h40 | 24 h  | 14/01 à 10h00       | 15/01 à 10h00     | 12 mm  |
  | 4  | Z1   | 15/01 à 10h40 | 48 h  | 13/01 à 10h00       | 15/01 à 10h00     | 57 mm  |
  | 5  | Z2   | 15/01 à 10h40 | 24 h  | 14/01 à 10h00       | 15/01 à 10h00     | 120 mm |
  | 6  | Z1   | 15/01 à 09h59 | 24 h  | 14/01 à 09h00       | 15/01 à 09h00     | 49 mm  |
  | 7  | Z1   | 15/01 à 10h00 | 24 h  | 14/01 à 10h00       | 15/01 à 10h00     | 12 mm  |
  | 8  | Z1   | 15/01 à 10h59 | 24 h  | 14/01 à 10h00       | 15/01 à 10h00     | 12 mm  |
  | 9  | Z1   | 15/01 à 11h00 | 24 h  | 14/01 à 11h00       | 15/01 à 11h00     | 38 mm  |
Et chaque cumul est disponible
Et les résultats restent identiques si les heures sont fournies dans l'ordre inverse
```

## Données

| Élément | Valeur |
|---|---:|
| Heures et dates | heure de La Réunion (UTC+4) ; les données sont fournies en UTC |
| Fuseau du test | UTC |
| Période du cumul | début inclus et fin exclue ; les heures sont repérées par leur début |
| Date de mise à jour de chaque pluie | heure de début de cette pluie |
| Âge maximal des prévisions | 6 h (paramètre de test) |
| Zone, durée et horloge | fournies au calcul |
| Historique fourni | toutes les heures des deux zones, même hors de la période demandée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| N° 1 et 2 | 3 et 6 mm | 3 ; 1 + 2 + 3 |
| N° 3, 7 et 8 | 12 mm | 4 + 1,5 + 0,5 + 1 + 2 + 3 |
| N° 4 | 57 mm | 5 + 40 + 12 ; les 60 mm du 13/01 à 09h00 sont exclus |
| N° 5 | 120 mm | 24 × 5 ; seulement `Z2` |
| N° 6 | 49 mm | 40 + 4 + 1,5 + 0,5 + 1 + 2 ; l'heure de 09h00 n'est pas terminée |
| N° 9 | 38 mm | 1,5 + 0,5 + 1 + 2 + 3 + 30 ; l'heure de 10h00 est terminée |
| Heures utilisées | 1, 3, 24 ou 48 | autant que la durée demandée |
| Heure en cours et heure suivante | jamais utilisées | par exemple, 30 et 20 mm à 10h40 |

## Ce que ce cas ne vérifie pas

- l'enregistrement des pluies, couvert par `CASE-METEO-19` ;
- une heure manquante ou une prévision trop ancienne, couvertes par `CASE-METEO-21` ;
- le début de l'historique après la mise en service, couvert par `CASE-METEO-23` ;
- la période et le seuil choisis par une règle, et l'effet du cumul : `CASE-TRAIL-20` pour l'état d'un sentier, `CASE-CALC-26` pour le verdict et `CASE-PECHE-02` pour la clarté ;
- l'absence du cumul dans les réponses destinées aux écrans, couverte par `CASE-METEO-22`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_20_cumul_exact_des_heures_terminees`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-20.test.ts

## Revue du test automatisé

- [ ] Le test s'exécute en UTC et fournit l'horloge au calcul.
- [ ] Chaque calcul reçoit les historiques complets des deux zones, sans filtre préalable.
- [ ] Le test vérifie le cumul, sa disponibilité et les deux limites de la période.
- [ ] Les calculs dans l'ordre inverse ne réutilisent pas les premiers résultats.
- [ ] Les valeurs aux limites sont toutes différentes, pour détecter un décalage d'une heure.
- [ ] Le test échoue si l'heure en cours est volontairement ajoutée au cumul.
- [ ] Le test échoue si la première heure de la période est volontairement oubliée.
- [ ] Le test échoue si la période est volontairement calculée à la minute, de 10h40 à 10h40.
- [ ] Le test échoue si la dernière heure terminée est volontairement oubliée à une heure exacte (n° 7 et 9).
- [ ] Le test échoue si les pluies de `Z1` et de `Z2` sont volontairement additionnées.
- [ ] Le test échoue si une moyenne remplace volontairement la somme.
- [ ] Le test échoue si la durée demandée est volontairement ignorée.
- [ ] Le nom du test contient `CASE_METEO_20`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
