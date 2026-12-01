# CASE-TRAIL-27 — Trajet conseillé disponible à tous ses passages

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-2` ; cas limite 2
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un trajet conseillé emprunte seulement des sentiers du panel, disponibles à leur
heure de passage, à l'aller et au retour (`REQ-008`, `R-01`, `R-02`, `R-03`). Si
cette règle casse, l'alternative présentée comme sûre peut contenir un sentier
dangereux au moment où l'utilisateur y passe.

## Cas

```gherkin
Étant donné un trajet choisi en aller-retour par « M1 », un sentier du panel fermé
Et « X1 », un sentier ouvert hors panel, proche du départ
Et ces deux autres parcours pilotes, avec leurs passages :
  | sentier | parcours         | aller            | retour           |
  | R1      | Roche Écrite     | 08h10 à 08h50    | 11h10 à 11h50    |
  | R2      | Roche Écrite     | 09h10 à 09h50    | 10h10 à 10h50    |
  | P1      | Piton des Neiges | 08h10 à 08h50    | 11h10 à 11h50    |
  | P2      | Piton des Neiges | 09h10 à 09h50    | 10h10 à 10h50    |
Et chaque sentier de ces deux parcours a une règle « pluie forte », déclenchée au-delà de 10 mm/h
Et ces situations, testées séparément :
  | n° | pluie de 12 mm/h                      | état des sentiers                            |
  | 1  | zone de Piton des Neiges, à 08h00     | tous ouverts                                 |
  | 2  | zone de Roche Écrite, à 10h00         | tous ouverts                                 |
  | 3  | zone de Roche Écrite, à 07h00 et 12h00 | P1 fermé, les autres ouverts                 |
  | 4  | aucune                                | R1 fermé, les autres ouverts                 |
  | 5  | zone de Roche Écrite, à 08h00         | R1 fermé par sa source mais forcé « ouvert », les autres ouverts |

Quand l'application choisit le trajet conseillé
Alors les résultats sont :
  | n° | trajet conseillé | parcours écarté, avec le sentier et le passage en cause |
  | 1  | Roche Écrite     | Piton des Neiges : P1, à l'aller                         |
  | 2  | Piton des Neiges | Roche Écrite : R2, au retour                             |
  | 3  | Roche Écrite     | Piton des Neiges : P1, fermé                             |
  | 4  | Piton des Neiges | Roche Écrite : R1, fermé                                 |
  | 5  | Piton des Neiges | Roche Écrite : R1, à l'aller                             |
Et le parcours contenant « M1 » est toujours écarté
Et « X1 » n'est jamais dans le trajet conseillé
Et le trajet conseillé emprunte les deux sentiers de son parcours, à l'aller puis au retour
```

## Données

| Élément | Valeur |
|---|---:|
| Date des passages | 15/01/2027 (La Réunion, UTC+4) |
| Zones météo | une zone pour `R1` et `R2`, une autre pour `P1` et `P2` |
| Pluie prévue hors des valeurs du tableau | 2 mm/h de 07h00 à 12h59 dans les deux zones |
| `M1` | seul sentier du parcours « La Possession → Mafate » dans ce cas |
| États, prévisions et règles | données à jour ; règles de test marquées comme validées |
| Filtres et verdicts | filtres respectés et verdict « favorable » pour un candidat disponible |
| Alertes et vigilance | aucune |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Règle à 12 et à 2 mm/h | déclenchée, puis non déclenchée | 12 > 10 et 2 ≤ 10 |
| Situation 1 | « Roche Écrite » | la pluie de 08h00 touche le passage aller sur `P1` |
| Situation 2 | « Piton des Neiges » | la pluie de 10h00 touche seulement le passage retour sur `R2` |
| Situation 3 | « Roche Écrite » | aucun passage sur `R1` ou `R2` à 07h00 ou à 12h00 ; `P1` est fermé |
| Situation 4 | « Piton des Neiges » | `R1` est fermé |
| Situation 5 | « Piton des Neiges » | `R1` est forcé « ouvert », mais sa règle est déclenchée à l'aller |
| Candidats disponibles | 1 dans chaque situation | le classement n'a donc pas d'effet |

## Ce que ce cas ne vérifie pas

- le déclenchement du trajet conseillé, couvert par `CASE-TRAIL-26` ;
- les filtres, couverts par `CASE-TRAIL-28`, et le classement, couvert par `CASE-TRAIL-59` ;
- un état inconnu ou une règle non évaluable, couverts par `CASE-TRAIL-37` ;
- l'absence de candidat disponible, couverte par `CASE-TRAIL-31` ;
- l'évaluation des règles, couverte par `CASE-TRAIL-20` et `CASE-TRAIL-45` ;
- le calcul des heures de passage, couvert par `CASE-CALC-04`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_27_trajet_conseille_disponible_a_chaque_passage`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-27.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test fournit les passages, les états, les règles et les prévisions ; il ne fournit pas directement la disponibilité des candidats.
- [ ] Le test vérifie le parcours choisi et tous ses passages, à l'aller et au retour.
- [ ] Le test vérifie la trace de calcul : le parcours écarté, le sentier et le motif attendus.
- [ ] La situation 2 prouve qu'un sentier disponible à l'aller peut écarter un candidat au retour.
- [ ] La situation 3 contient de la pluie forte seulement en dehors des passages.
- [ ] `X1` est toujours ouvert, proche du départ et conforme aux filtres.
- [ ] Le test échoue si les passages du retour sont volontairement ignorés.
- [ ] Le test échoue si toute pluie forte de la journée écarte volontairement un candidat.
- [ ] Le test échoue si une fermeture ou une règle déclenchée est volontairement ignorée pour un candidat.
- [ ] Le test échoue si un sentier hors panel ou le parcours contenant « M1 » est volontairement proposé.
- [ ] Le nom du test contient `CASE_TRAIL_27`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
