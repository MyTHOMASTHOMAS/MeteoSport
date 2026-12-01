# CASE-METEO-18 — Passage hors de la période couverte signalé

**Spécification :** `SPEC-METEO-04`
**Critère d'acceptation :** `AC-3` ; cas limites 2 et 3
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Si la source ne couvre pas l'heure d'un passage, la météo de ce tronçon est
indisponible et ce manque est signalé (`REQ-103`, `R-07`). L'application n'utilise
jamais une autre heure, un autre jour ou une autre zone. Si cette règle casse, une
météo inventée peut cacher un danger, par exemple après minuit.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 08h00, heure de La Réunion
Et ces périodes couvertes, avec une valeur à chaque heure :
  | zone | première heure | dernière heure | température |
  | Z1   | 15/01 à 00h00  | 15/01 à 22h00  | 21 °C       |
  | Z2   | 15/01 à 00h00  | 16/01 à 23h00  | 16 °C       |
  | Z3   | 15/01 à 10h00  | 16/01 à 23h00  | 18 °C       |

Quand l'application établit la météo de ces passages dans un même calcul
Alors les résultats sont :
  | passage | zone | du            | au            | météo        |
  | 1       | Z3   | 15/01 à 09h10 | 15/01 à 09h40 | indisponible |
  | 2       | Z3   | 15/01 à 10h10 | 15/01 à 10h40 | 18 °C        |
  | 3       | Z1   | 15/01 à 22h10 | 15/01 à 22h59 | 21 °C        |
  | 4       | Z1   | 15/01 à 23h00 | 15/01 à 23h40 | indisponible |
  | 5       | Z1   | 16/01 à 00h10 | 16/01 à 00h40 | indisponible |
  | 6       | Z2   | 16/01 à 00h40 | 16/01 à 00h59 | 16 °C        |
Et chaque passage avec une météo contient aussi la pluie, le vent moyen et les rafales de sa prévision
Et les passages 1, 4 et 5 ne contiennent aucune valeur de prévision
Et chacun de ces trois passages indique sa zone, l'heure non couverte et que la météo est indisponible
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 08h00 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Mise à jour des prévisions | 15/01/2027 à 07h00 pour les trois zones |
| Âge maximal des prévisions | 6 h (paramètre de test) |
| Autres mesures | présentes à chaque heure couverte |
| Heures non couvertes | absentes des données |
| Passages | dates, heures et zones fournies au calcul ; ils n'ont pas besoin de se suivre |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Passage 1 | indisponible | l'heure de 09h00 est avant 10h00, la première heure de `Z3` |
| Passage 2 | 18 °C | la période de `Z3` commence à 10h00 |
| Passage 3 | 21 °C | l'heure de 22h00 est valable jusqu'à 22h59 |
| Passage 4 | indisponible | `Z1` n'a pas de prévision pour 23h00 |
| Passage 5 | indisponible | `Z1` couvre 00h00 le 15/01, mais pas le 16/01 |
| Passage 6 | 16 °C | `Z2` couvre le 16/01 à 00h00 |
| Passages indisponibles | 3 sur 6 | 1, 4 et 5 |
| Âge des prévisions | 1 h : à jour | 08h00 − 07h00 ≤ 6 h ; seule leur période est trop courte |

## Ce que ce cas ne vérifie pas

- le choix de l'heure commencée et du lendemain quand toutes les heures sont couvertes, vérifié par `CASE-METEO-16` ;
- un passage sans zone, couvert par `CASE-METEO-10` et `CASE-METEO-16` ;
- un passage partiellement couvert sur plusieurs heures, couvert par `CASE-METEO-34` ;
- une valeur absente dans une heure couverte, couverte par `CASE-METEO-13` pour les prévisions sur 3 jours ;
- des prévisions périmées, couvertes par `CASE-METEO-26` ;
- l'effet sur une règle de sécurité, couvert par `CASE-TRAIL-45`, et sur le verdict, couvert par `CASE-CALC-27` ;
- la date de mise à jour dans le message : la spec ne dit pas s'il faut l'indiquer pour une heure non couverte ;
- l'affichage, couvert par `CASE-METEO-41`, et la formulation exacte du message.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_18_passage_hors_de_la_periode_couverte`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-18.test.ts

## Revue du test automatisé

- [ ] Le test utilise des dates complètes et fournit les trois zones pour chaque passage.
- [ ] Les heures non couvertes sont absentes des données ; elles ne contiennent pas de valeurs vides.
- [ ] Le test vérifie les quatre mesures des passages disponibles et leur absence pour les trois autres.
- [ ] Une valeur absente n'est pas remplacée par 0.
- [ ] Le résultat distingue une heure non couverte d'une zone absente ou de prévisions périmées.
- [ ] Le test vérifie que les passages indisponibles ne bloquent pas les autres.
- [ ] Le test échoue si la première heure de `Z3` est volontairement utilisée pour le passage 1.
- [ ] Le test échoue si la prévision de 22h00 est volontairement répétée pour le passage 4.
- [ ] Le test échoue si la prévision du 15/01 à 00h00 est volontairement utilisée pour le passage 5.
- [ ] Le test échoue si `Z2` remplace volontairement `Z1` après minuit.
- [ ] Le test échoue si une météo indisponible n'est volontairement pas signalée.
- [ ] Le nom du test contient `CASE_METEO_18`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
