# CASE-METEO-17 — Une prévision distincte à l'aller et au retour

**Spécification :** `SPEC-METEO-04`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

En aller-retour, un même tronçon est parcouru à deux moments. Chaque passage a donc
sa propre prévision et sa date de mise à jour (`REQ-002`, `REQ-007`, `REQ-104`,
`R-03`). Si cette règle casse, une forte pluie au retour peut être cachée par le
beau temps de l'aller.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 07h00, heure de La Réunion
Et les tronçons « T1 » dans la zone « Z1 », et « T2 » et « T3 » dans la zone « Z2 »
Et ces prévisions pour le 15/01 :
  | zone | heure | température | pluie |
  | Z1   | 08h00 | 22 °C       | 0 mm  |
  | Z1   | 14h00 | 25 °C       | 12 mm |
  | Z2   | 09h00 | 16 °C       | 1 mm  |
  | Z2   | 10h00 | 17 °C       | 3 mm  |
  | Z2   | 13h00 | 19 °C       | 6 mm  |

# Aller-retour
Quand l'application établit la météo de ces passages
Alors les prévisions sont, dans cet ordre :
  | passage | tronçon | sens   | du    | au    | température | pluie | mise à jour |
  | 1       | T1      | aller  | 08h10 | 08h40 | 22 °C       | 0 mm  | 05h00       |
  | 2       | T2      | aller  | 09h10 | 09h40 | 16 °C       | 1 mm  | 05h30       |
  | 3       | T3      | aller  | 10h05 | 10h15 | 17 °C       | 3 mm  | 05h30       |
  | 4       | T3      | retour | 10h15 | 10h25 | 17 °C       | 3 mm  | 05h30       |
  | 5       | T2      | retour | 13h10 | 13h40 | 19 °C       | 6 mm  | 05h30       |
  | 6       | T1      | retour | 14h10 | 14h40 | 25 °C       | 12 mm | 05h00       |
Et chaque passage indique son tronçon, son sens, sa zone et l'heure de sa prévision
Et les passages 3 et 4 restent séparés, même avec la même prévision

# Prévision absente au retour
Quand l'application refait ce calcul sans la prévision de « Z1 » à 14h00
Alors seul le passage 6 n'a pas de météo
Et les passages 1 à 5 ont les mêmes prévisions que dans le tableau

# Aller simple
Quand l'application établit la météo des passages 1 à 3 seulement
Alors elle renvoie les mêmes trois prévisions, sans passage retour
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Passages | dates, heures, zones et sens fournis au calcul |
| Mise à jour des prévisions | `Z1` : 15/01/2027 à 05h00 ; `Z2` : 15/01/2027 à 05h30 |
| Âge maximal des prévisions | 6 h (paramètre de test) |
| Autres mesures | présentes et différentes pour chaque zone et chaque heure |
| Autres heures des deux zones | présentes, avec 40 °C et 99 mm |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Passages en aller-retour | 6 | 3 tronçons × 2 sens |
| `T1` | 08h00 à l'aller, 14h00 au retour | 08h10 et 14h10 sont dans ces heures |
| `T2` | 09h00 à l'aller, 13h00 au retour | 09h10 et 13h10 sont dans ces heures |
| `T3` | 10h00 dans les deux sens | les deux passages ont lieu entre 10h00 et 10h59 |
| Pluie de `T1` | 0 mm, puis 12 mm | la pluie de l'aller ne remplace pas celle du retour |
| Sans la prévision de 14h00 | 5 passages avec une météo | 6 − 1 ; la valeur de l'aller n'est pas reprise |
| Passages en aller simple | 3 | 3 tronçons × 1 sens |
| Âges des prévisions | 2 h et 1 h 30 : à jour | 07h00 − 05h00 et 07h00 − 05h30 ; ≤ 6 h |

## Ce que ce cas ne vérifie pas

- la construction des passages aller et retour, couverte par `CASE-TRAIL-05`, et leurs heures, couvertes par `CASE-CALC-04` ;
- le choix de la prévision pour un seul passage, couvert par `CASE-METEO-16` ;
- une heure hors de la période couverte, couverte par `CASE-METEO-18` ;
- un passage sur plusieurs heures, couvert par `CASE-METEO-34` ;
- une règle de sécurité déclenchée seulement à l'aller ou au retour, couverte par `CASE-TRAIL-45` ;
- l'affichage séparé des passages, couvert par `CASE-METEO-41` ;
- un itinéraire en boucle, que le CDC ne prévoit pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_17_prevision_distincte_aller_et_retour`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-17.test.ts

## Revue du test automatisé

- [ ] Le test vérifie l'ordre, le tronçon, le sens, la zone, l'heure et la date de mise à jour des six passages.
- [ ] Le test vérifie toutes les mesures fournies, et pas seulement la température et la pluie.
- [ ] Les passages 3 et 4 sont deux résultats, même si leurs valeurs sont identiques.
- [ ] La prévision absente est retirée d'une nouvelle copie des données, sans changer les autres valeurs.
- [ ] Le test échoue si la météo de l'aller est volontairement reprise pour le retour.
- [ ] Le test échoue si un tronçon n'a volontairement qu'un seul résultat pour ses deux passages.
- [ ] Le test échoue si les passages 3 et 4 sont volontairement réunis.
- [ ] Le test échoue si la prévision absente au retour est volontairement remplacée par celle de l'aller.
- [ ] Le test échoue si un passage retour est volontairement ajouté à l'aller simple.
- [ ] Le test échoue si une même date est volontairement utilisée pour les deux zones.
- [ ] Le nom du test contient `CASE_METEO_17`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
