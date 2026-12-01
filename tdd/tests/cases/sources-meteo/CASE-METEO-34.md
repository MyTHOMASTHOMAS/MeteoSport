# CASE-METEO-34 — Une prévision pour chaque heure parcourue

**Spécification :** `SPEC-METEO-04`
**Critère d'acceptation :** `AC-5` ; cas limite 6
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Si un passage dure plusieurs heures dans une même zone, il est coupé à chaque
changement d'heure. Chaque partie a sa propre prévision (`REQ-007`, `R-03`). Cette
coupure est une hypothèse de l'équipe. L'heure de fin du passage est exclue (`P-9`).
Si cette règle casse, une forte pluie pendant une seule heure peut être oubliée, ou
un danger peut être ajouté pour une heure qui n'est pas parcourue.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 08h00, heure de La Réunion
Et ces prévisions de pluie :
  | zone             | jour  | 09h00 | 10h00 | 11h00 | 12h00 | 23h00 |
  | Cirque de Mafate | 15/01 | 1 mm  | 12 mm | 2 mm  | 2 mm  | 5 mm  |
  | La Possession    | 15/01 | 7 mm  | 8 mm  | 9 mm  | 10 mm | 11 mm |
Et une pluie prévue de 6 mm pour « Cirque de Mafate » le 16/01 à 00h00

# Traversée de plusieurs heures
Étant donné un tronçon plat de 8,5 km dans « Cirque de Mafate »
Et un passage de 09h20 à 12h10 à vitesse constante
Quand l'application établit sa météo
Alors les parties sont, dans cet ordre :
  | partie | du    | au    | longueur | prévision | pluie |
  | 1      | 09h20 | 10h00 | 2 km     | 09h00     | 1 mm  |
  | 2      | 10h00 | 11h00 | 3 km     | 10h00     | 12 mm |
  | 3      | 11h00 | 12h00 | 3 km     | 11h00     | 2 mm  |
  | 4      | 12h00 | 12h10 | 0,5 km   | 12h00     | 2 mm  |

# Début et fin du passage
Quand l'application établit la météo de ces passages dans « Cirque de Mafate », séparément
Alors les heures de prévision utilisées sont :
  | n° | du            | au            | heures utilisées               |
  | 1  | 15/01 à 09h20 | 15/01 à 10h00 | 09h00                          |
  | 2  | 15/01 à 09h20 | 15/01 à 10h01 | 09h00, 10h00                   |
  | 3  | 15/01 à 10h00 | 15/01 à 11h00 | 10h00                          |
  | 4  | 15/01 à 23h30 | 16/01 à 00h30 | 23h00 le 15/01, 00h00 le 16/01 |

# Changement de zone et d'heure
Étant donné un passage dans « Cirque de Mafate » de 09h20 à 10h30, puis dans « La Possession » de 10h30 à 11h10
Quand l'application établit leur météo
Alors les parties sont, dans cet ordre :
  | partie | zone             | du    | au    | pluie |
  | 1      | Cirque de Mafate | 09h20 | 10h00 | 1 mm  |
  | 2      | Cirque de Mafate | 10h00 | 10h30 | 12 mm |
  | 3      | La Possession    | 10h30 | 11h00 | 8 mm  |
  | 4      | La Possession    | 11h00 | 11h10 | 9 mm  |

# Heure manquante
Quand l'application refait le calcul de la traversée de 09h20 à 12h10 sans la prévision de 10h00
Alors seule la partie de 10h00 à 11h00 n'a pas de météo, et ce manque est signalé
Et les trois autres parties ne changent pas
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 08h00 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Heures sans date | 15/01/2027 |
| Mise à jour des prévisions | 15/01/2027 à 07h00, avec un âge maximal de 6 h |
| Autres mesures | présentes et différentes à chaque heure, sauf à 11h00 et 12h00 pour « Cirque de Mafate » : toutes les mesures y sont identiques |
| Vitesse de la traversée | 3 km/h, sans pause |
| Passages et zones | fournis au calcul |
| Tolérance pour les longueurs | ± 0,001 km |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Durée de la traversée | 170 min | 8,5 km ÷ 3 km/h × 60 ; de 09h20 à 12h10 |
| Durée des quatre parties | 40, 60, 60 et 10 min | coupures à 10h00, 11h00 et 12h00 |
| Longueurs | 2, 3, 3 et 0,5 km | durée ÷ 60 × 3 km/h |
| Longueur totale | 8,5 km | 2 + 3 + 3 + 0,5 |
| Parties 3 et 4 de la traversée | séparées | deux heures différentes, même si leurs valeurs sont identiques |
| N° 1 et n° 2 | 1 partie, puis 2 | 10h00 est exclue si le passage finit à 10h00 ; elle est utilisée s'il finit à 10h01 |
| N° 3 | 1 partie | 10h00 est incluse et 11h00 exclue |
| N° 4 | 2 parties : 5 mm, puis 6 mm | coupure à 00h00 le 16/01 (20h00 UTC le 15/01) |
| Changement de zone et d'heure | 4 parties : 40, 30, 30 et 10 min | coupures à 10h00 (heure), 10h30 (zone) et 11h00 (heure) |
| Traversée sans la prévision de 10h00 | 3 parties sur 4 avec une météo | 4 − 1 ; la pluie n'est pas calculée avec 1 et 2 mm |

## Ce que ce cas ne vérifie pas

- le calcul des heures de début et de fin, couvert par `CASE-CALC-04` ;
- la position des coupures quand la vitesse change, qui relève de `SPEC-CALC-01` ;
- la coupure d'un tronçon entre deux zones, couverte par `CASE-METEO-39` ;
- le choix d'une seule heure, couvert par `CASE-METEO-16`, et un passage entièrement hors de la période couverte, couvert par `CASE-METEO-18` ;
- les deux passages d'un aller-retour, couverts par `CASE-METEO-17` ;
- l'utilisation de toutes les heures par une règle de sécurité, vérifiée pour un passage de 09h30 à 10h30 par `CASE-TRAIL-45` ;
- l'affichage des heures, couvert par `CASE-METEO-41`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_34_une_prevision_par_heure_parcourue`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-34.test.ts

## Revue du test automatisé

- [ ] Le test s'exécute en UTC et utilise des dates complètes.
- [ ] Le test vérifie l'ordre, les heures, la zone et toutes les mesures de chaque partie.
- [ ] Pour la traversée de 8,5 km, le test vérifie aussi chaque longueur et leur somme.
- [ ] La fin de chaque partie est exactement le début de la suivante, sans durée nulle.
- [ ] La prévision de 10h00 est retirée d'une nouvelle copie des données.
- [ ] Le test échoue si seule l'heure de début ou du milieu du passage est volontairement utilisée.
- [ ] Le test échoue si la prévision de 10h00 est volontairement ajoutée au n° 1 ou oubliée au n° 2.
- [ ] Le test échoue si deux parties de valeurs identiques sont volontairement réunies.
- [ ] Le test échoue si les prévisions des heures parcourues sont volontairement remplacées par une moyenne.
- [ ] Le test échoue si une zone est volontairement utilisée pour tout le passage qui en traverse deux.
- [ ] Le test échoue si une heure manquante est volontairement inventée ou bloque les autres parties.
- [ ] Le nom du test contient `CASE_METEO_34`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
