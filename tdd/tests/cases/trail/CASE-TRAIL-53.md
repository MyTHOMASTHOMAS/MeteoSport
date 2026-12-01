# CASE-TRAIL-53 — Règles de sécurité reproductibles, sans IA

**Spécification :** `SPEC-TRAIL-05`
**Critère d'acceptation :** `AC-9` ; cas limites 3, 3 bis, 4, 6, 7 et 13
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Avec les mêmes données et les mêmes paramètres, les règles de sécurité donnent
toujours le même résultat (`REQ-107`). Elles sont fixes et n'utilisent jamais
d'IA (`R-05`). Si cette règle casse, un sentier peut être ouvert pour un
utilisateur et désactivé pour un autre, dans la même situation.

## Cas

```gherkin
Étant donné le jeu de référence « état des sentiers », avec ces situations :
  | sentier | situation                                                                 |
  | G1      | source en panne ; dernier état « ouvert » périmé                          |
  | G2      | aucune source et aucun état jamais reçu                                   |
  | G3      | ouvert ; la prévision nécessaire à la règle est indisponible              |
  | G4      | source « fermé », forçage « ouvert » et pluie de 12 mm/h                  |
  | G5      | ouvert ; heure de passage non estimable                                   |
  | G6      | ouvert ; pluie de 2 mm/h                                                  |
  | G7      | fermé ; pluie de 12 mm/h                                                  |

Quand l'application évalue ce jeu de référence
Alors les résultats sont :
  | sentier | état                                               | règle de pluie  | désactivé |
  | G1      | inconnu — source indisponible                      | non déclenchée  | non       |
  | G2      | aucune information d'état — disponible par défaut  | non déclenchée  | non       |
  | G3      | ouvert                                             | non évaluable   | non       |
  | G4      | désactivé par une règle de sécurité                | déclenchée      | oui       |
  | G5      | ouvert                                             | non évaluable   | non       |
  | G6      | ouvert                                             | non déclenchée  | non       |
  | G7      | fermé                                              | déclenchée      | oui       |

Quand le même jeu est évalué dans ces conditions :
  | n° | condition                                     |
  | 1  | une seconde fois, avec les mêmes données      |
  | 2  | avec toutes les listes dans un autre ordre    |
  | 3  | avec l'IA désactivée                          |
  | 4  | avec l'IA activée, mais indisponible          |
Alors les résultats et leur trace de calcul sont toujours identiques
Et aucun appel n'est envoyé à l'IA

# Une règle fixe, avec un paramètre
Quand seul le seuil de pluie passe de 10 à 15 mm/h
Alors « G4 » est ouvert et n'est plus désactivé
Et la règle de « G7 » n'est plus déclenchée, mais « G7 » reste fermé
```

## Données

| Élément | Valeur |
|---|---:|
| Instant du calcul | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Sentiers | tous dans le panel pilote, avec la même règle de pluie |
| Passage sur `G1` à `G4`, `G6` et `G7` | de 09h10 à 09h50 |
| Règle de pluie | déclenchée au-delà du seuil de 10 mm/h, à l'heure de passage ; règle de test marquée comme validée |
| Pluie prévue pour `G1` et `G2` | 2 mm/h |
| Pluie prévue pour `G5` | 12 mm/h à toutes les heures du 15/01/2027 |
| État et prévision, sauf indication contraire | reçus le 15/01/2027 à 06h00 et 05h00, à jour |
| Dernier état de `G1` | le 13/01/2027 à 06h00 |
| Forçage de `G4` | le 14/01/2027 à 18h00, sans limite |
| Âges maximaux | 24 h pour les états, 6 h pour les prévisions (paramètres de test) |
| Jeu de référence | `server/tests/jeux-reference/trail/etat-sentiers.json`, avec les données, les résultats et la trace attendue |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Âge du dernier état de `G1` | 49 h, périmé | du 13/01 à 06h00 au 15/01 à 07h00 ; 49 > 24 |
| Règle à 2 et à 12 mm/h, seuil de 10 mm/h | non déclenchée, puis déclenchée | 2 ≤ 10 et 12 > 10 |
| `G5` | règle non évaluable | aucune heure ne permet de choisir une prévision, même si elles sont toutes de 12 mm/h |
| Sentiers désactivés, seuil de 10 mm/h | 2 sur 7 | `G4` par sa règle et `G7` par sa fermeture |
| Résultats différents dans les quatre conditions | 0 sur 4 | mêmes données et paramètres, quel que soit leur ordre |
| Règle à 12 mm/h, seuil de 15 mm/h | non déclenchée | 12 ≤ 15 |
| Sentiers désactivés, seuil de 15 mm/h | 1 sur 7 | seulement `G7`, encore fermé |
| Appels à l'IA | 0 | les règles de sécurité n'utilisent pas d'IA |

## Ce que ce cas ne vérifie pas

- les situations détaillées, couvertes par `CASE-TRAIL-18` à `CASE-TRAIL-21`, `CASE-TRAIL-35`, `CASE-TRAIL-45` et `CASE-TRAIL-69` ;
- la sélection reproductible du trajet conseillé, couverte par `CASE-TRAIL-54` ;
- la reproductibilité des autres calculs, qui relève des cas `CALC` ;
- les textes rédigés par l'IA, couverts par `CASE-CALC-30` et `CASE-CALC-31` ;
- l'absence de base, de réseau, d'horloge et de hasard dans tout le code de calcul, qui relève des cas `ARCH` ;
- les seuils réels, leur référence publique et leur validation, couvertes par `CASE-TRAIL-55`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_53_regles_de_securite_reproductibles_sans_ia`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-53.test.ts

## Revue du test automatisé

- [ ] Le test s'exécute en UTC, sans base ni horloge réelle, et tout appel réseau le fait échouer.
- [ ] Le jeu de référence contient toutes les données et les paramètres ; les résultats et la trace sont calculés à la main.
- [ ] Le test rend les données non modifiables et vérifie qu'elles sont identiques après chaque évaluation.
- [ ] Le test compare tous les résultats et toute la trace, avant arrondi, et pas seulement l'état.
- [ ] Pour la condition 2, le test change l'ordre des sentiers, des règles et des prévisions, puis compare les résultats par identifiant.
- [ ] Le moteur ne reçoit aucun client d'IA ; avec l'IA activée ou désactivée dans la configuration, aucun appel n'est envoyé.
- [ ] Le changement de seuil est fait dans les données de la règle, sans modifier le code.
- [ ] Le test échoue si l'heure du poste ou un nombre aléatoire est volontairement utilisé.
- [ ] Le test échoue si l'ordre des données change volontairement le résultat.
- [ ] Le test échoue si un appel à l'IA est volontairement ajouté.
- [ ] Le test échoue si le seuil de la règle est volontairement ignoré.
- [ ] Le nom du test contient `CASE_TRAIL_53`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
