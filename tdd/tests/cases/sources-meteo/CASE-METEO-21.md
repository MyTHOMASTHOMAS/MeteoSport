# CASE-METEO-21 — Cumul indisponible si une heure n'est pas valable

**Spécification :** `SPEC-METEO-05`
**Critère d'acceptation :** `AC-3` ; cas limite 1
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Si une heure manque, le cumul est indisponible et n'est pas estimé (`REQ-103`,
`R-07`, `R-10`). Une prévision trop ancienne compte aussi comme manquante (`P-12`).
Ainsi, des prévisions reçues avant un long arrêt ne peuvent pas compléter
l'historique. Si cette règle casse, un cumul trop faible peut cacher un danger,
comme un radier submergé. **`P-12` reste à valider par l'équipe et le client.**

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 10h40, heure de La Réunion
Et un cumul demandé sur 24 heures pour la zone « Z1 »
Et une pluie de 0,5 mm à chaque heure, du 14/01 à 09h00 au 15/01 à 10h00
Et une date de mise à jour égale au début de chaque heure

# Une seule heure change
Quand on calcule le cumul après chacun de ces changements, séparément :
  | n° | heure         | changement                           |
  | 1  | aucune        | aucun                                |
  | 2  | 15/01 à 03h00 | heure absente                        |
  | 3  | 14/01 à 10h00 | heure absente                        |
  | 4  | 15/01 à 09h00 | heure absente                        |
  | 5  | 15/01 à 03h00 | heure présente, sans valeur de pluie |
  | 6  | 14/01 à 09h00 | heure absente                        |
  | 7  | 15/01 à 10h00 | heure absente                        |
  | 8  | 15/01 à 03h00 | pluie de 0 mm                        |
  | 9  | 15/01 à 03h00 | mise à jour le 14/01 à 21h00         |
  | 10 | 15/01 à 03h00 | mise à jour le 14/01 à 20h59         |
  | 11 | 15/01 à 03h00 | mise à jour le 15/01 à 03h20         |
  | 12 | 15/01 à 03h00 | mise à jour le 15/01 à 05h00         |
Alors les résultats sont :
  | n° | cumul        |
  | 1  | 12 mm        |
  | 2  | indisponible |
  | 3  | indisponible |
  | 4  | indisponible |
  | 5  | indisponible |
  | 6  | 12 mm        |
  | 7  | 12 mm        |
  | 8  | 11,5 mm      |
  | 9  | 12 mm        |
  | 10 | indisponible |
  | 11 | 12 mm        |
  | 12 | 12 mm        |

# Arrêt de la collecte
Quand on calcule le cumul dans chacune de ces situations, séparément :
  | n° | heures avec une autre date de mise à jour | date de mise à jour |
  | 13 | du 14/01 à 20h00 au 15/01 à 09h00         | le 14/01 à 20h00    |
  | 14 | du 15/01 à 04h00 au 15/01 à 09h00         | le 15/01 à 04h00    |
  | 15 | du 14/01 à 20h00 au 15/01 à 09h00         | le 15/01 à 10h00    |
Alors les résultats sont :
  | n° | heures trop anciennes | cumul        |
  | 13 | 7                     | indisponible |
  | 14 | 0                     | 12 mm        |
  | 15 | 0                     | 12 mm        |

# Âge maximal modifié
Quand on refait le calcul n° 10 avec un âge maximal de 7 heures
Alors le cumul vaut 12 mm

# Résultat indisponible
Et chaque cumul indisponible n'a aucune valeur, pas même le total des autres heures
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 10h40 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Période utilisée | du 14/01 à 10h00 inclus au 15/01 à 10h00 exclu (`P-10`) |
| Âge maximal des prévisions | 6 h, sauf pour le dernier calcul (paramètre de test) |
| Heure valable | date de mise à jour ≥ début de l'heure − âge maximal |
| Historique | remis à son état complet avant chaque situation |
| Valeurs de pluie dans les situations 13 à 15 | inchangées : 0,5 mm par heure |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Cumul complet | 12 mm | 24 × 0,5 |
| N° 2 à 5 | indisponible | une des 24 heures n'a pas de pluie |
| N° 6 et 7 | 12 mm | le 14/01 à 09h00 et l'heure en cours sont hors de la période |
| N° 8 | 11,5 mm | 23 × 0,5 + 0 ; 0 mm est une vraie valeur |
| N° 9 | 12 mm | de 21h00 à 03h00 : 6 h ; la limite est incluse |
| N° 10 | indisponible | de 20h59 à 03h00 : 6 h 01 > 6 h |
| N° 11 et 12 | 12 mm | mise à jour après le début de l'heure |
| N° 13 : dernière heure valable | 15/01 à 02h00 | 14/01 à 20h00 + 6 h |
| N° 13 : heures trop anciennes | 7 | de 03h00 à 09h00 |
| N° 14 : dernière heure permise | 15/01 à 10h00 | 04h00 + 6 h ; les heures jusqu'à 09h00 sont donc valables |
| N° 15 | 12 mm | après la reprise, la source a fourni de nouveau ces heures avec une date plus récente |
| N° 10 avec 7 h | 12 mm | 6 h 01 ≤ 7 h |
| Heure du 14/01 à 10h00 dans le n° 1 | valable, même si elle a commencé il y a 24 h 40 | les dates comparées sont celles de la mise à jour et du début de l'heure, pas celle du calcul |

## Ce que ce cas ne vérifie pas

- les limites de la période et les autres durées, couvertes par `CASE-METEO-20` ;
- l'enregistrement des pluies, couvert par `CASE-METEO-19` ;
- le début de l'historique et le choix entre deux réponses pour la même heure, couverts par `CASE-METEO-23` ;
- l'effet d'un cumul indisponible : `CASE-TRAIL-20` pour l'état d'un sentier, `CASE-CALC-27` pour le verdict et `CASE-PECHE-02` pour la clarté ;
- l'âge d'une prévision affichée, couvert par `CASE-METEO-26` ;
- la différence entre la pluie prévue et la pluie réelle.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_21_cumul_indisponible_heure_non_valable`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-21.test.ts

## Revue du test automatisé

- [ ] Chaque situation part d'une nouvelle copie de l'historique complet.
- [ ] Le test fournit toutes les heures et leur date de mise à jour, sans calculer leur validité à l'avance.
- [ ] Chaque résultat indisponible est différent de 0 et ne contient aucun total partiel.
- [ ] Les dates contiennent leur jour, car certaines mises à jour datent de la veille.
- [ ] L'âge maximal est fourni au calcul ; il n'est pas écrit dans le code de l'application.
- [ ] Le test échoue si une heure absente est volontairement comptée comme 0 mm ou estimée avec les autres heures.
- [ ] Le test échoue si seule la présence des heures est volontairement contrôlée, sans leur date de mise à jour.
- [ ] Le test échoue si une différence de 6 h est volontairement refusée ou si celle de 6 h 01 est acceptée.
- [ ] Le test échoue si l'âge est volontairement calculé entre la mise à jour et l'heure actuelle.
- [ ] Le test échoue si une heure hors de la période rend volontairement le cumul indisponible.
- [ ] Le test échoue si seule la première ou la dernière heure de la période est volontairement contrôlée.
- [ ] Le test échoue si une mise à jour faite après le début de l'heure est volontairement refusée.
- [ ] Le nom du test contient `CASE_METEO_21`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
