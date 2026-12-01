# CASE-TRAIL-54 — Sélection du trajet conseillé reproductible, sans IA

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-12`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Avec les mêmes données et les mêmes paramètres, l'application choisit toujours le
même trajet conseillé (`REQ-107`). Elle suit des règles fixes, sans IA (`R-05`). Si
cette règle casse, deux utilisateurs peuvent recevoir des conseils différents dans
la même situation. En cas d'égalité, l'ordre des identifiants suit la décision
`P-9`.

## Cas

```gherkin
Étant donné un trajet choisi dont un sentier de « La Possession → Mafate » est fermé
Et le jeu de référence « trajet conseillé », avec ces situations des deux autres parcours :
  | n° | Roche Écrite, identifiant « pilote-2 » | Piton des Neiges, identifiant « pilote-3 » |
  | 1  | disponible, verdict « favorable »      | disponible, verdict « défavorable »        |
  | 2  | disponible, verdict « favorable »      | disponible, verdict « favorable »          |
  | 3  | un sentier fermé                       | dénivelé trop élevé                        |

Quand l'application évalue chaque situation
Alors les résultats sont :
  | n° | résultat                                    |
  | 1  | Roche Écrite                                |
  | 2  | Roche Écrite                                |
  | 3  | message « aucun trajet conseillé disponible » |

Quand les trois situations sont évaluées dans ces conditions :
  | n° | condition                                    |
  | a  | une seconde fois, avec les mêmes données     |
  | b  | avec toutes les listes dans un autre ordre   |
  | c  | avec l'IA désactivée                         |
  | d  | avec l'IA activée, mais indisponible         |
Alors les résultats et leur trace de calcul sont toujours identiques
Et aucun appel n'est envoyé à l'IA
```

## Données

| Élément | Valeur |
|---|---:|
| Instant du calcul | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| Fuseau du test | UTC |
| Départ des deux candidats | à exactement 10 km du départ saisi, à vol d'oiseau |
| Départs et arrivées des candidats | différents de ceux du trajet choisi |
| Données dans les situations 1 et 2 | sentiers ouverts et vérifiés, filtres respectés, aucune alerte |
| Verdicts | calculés avec une grille de test : le vent rend « Piton des Neiges » défavorable dans la situation 1 |
| Dénivelé accepté | 1 000 m, pour un aller simple |
| Dénivelé de « Piton des Neiges » dans la situation 3 | 1 001 m |
| Jeu de référence | `server/tests/jeux-reference/trail/trajet-conseille.json`, avec les données, les résultats et la trace attendue |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Situation 1 | « Roche Écrite » | « favorable » passe avant « défavorable » |
| Situation 2 | « Roche Écrite » | tous les critères sont à égalité ; « pilote-2 » est avant « pilote-3 » |
| Situation 3 | message d'absence | un sentier est fermé, et 1 001 > 1 000 |
| Évaluations dans les conditions a à d | 12 | 3 situations × 4 conditions |
| Résultats ou traces différents | 0 sur 12 | mêmes données et paramètres, quel que soit leur ordre |
| Appels à l'IA | 0 | la sélection utilise seulement des règles fixes |

## Ce que ce cas ne vérifie pas

- l'ordre complet des critères, couvert par `CASE-TRAIL-59` ;
- la reproductibilité des règles qui désactivent un sentier, couverte par `CASE-TRAIL-53` ;
- la reproductibilité des autres calculs, qui relève des cas `CALC` ;
- les textes d'explication rédigés par l'IA, couverts par `CASE-CALC-30` et `CASE-CALC-31` ;
- l'absence de base, de réseau, d'horloge et de hasard dans tout le code de calcul, qui relève des cas `ARCH`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_54_trajet_conseille_reproductible_sans_ia`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-54.test.ts

## Revue du test automatisé

- [ ] Le test s'exécute en UTC, sans base ni horloge réelle, et tout appel réseau le fait échouer.
- [ ] Le jeu de référence contient toutes les données et les paramètres ; les résultats et la trace sont calculés à la main.
- [ ] Le test rend les données non modifiables et vérifie qu'elles sont identiques après chaque évaluation.
- [ ] Le test compare tout le résultat et toute la trace, y compris les candidats écartés, et pas seulement le trajet conseillé.
- [ ] Pour la condition b, le test change l'ordre des parcours, des sentiers, des règles et des prévisions, sans changer l'ordre des sentiers dans un parcours.
- [ ] Dans la situation 2, les deux distances sont exactement égales et seul l'identifiant départage les candidats.
- [ ] Le moteur ne reçoit aucun client d'IA ; avec l'IA activée ou désactivée dans la configuration, aucun appel n'est envoyé.
- [ ] Le test échoue si l'heure du poste ou un nombre aléatoire est volontairement utilisé.
- [ ] Le test échoue si l'ordre des données reçues change volontairement le résultat ou la trace.
- [ ] Le test échoue si un appel à l'IA est volontairement ajouté.
- [ ] Le nom du test contient `CASE_TRAIL_54`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
