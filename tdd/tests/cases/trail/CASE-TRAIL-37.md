# CASE-TRAIL-37 — Candidat écarté si un sentier ne peut pas être vérifié

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-9` ; cas limite 3
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un candidat est écarté si l'état d'un de ses sentiers est inconnu, ou si l'une de
ses règles de sécurité n'est pas évaluable (`REQ-008`, `R-07`, décision de
l'équipe). Si cette règle casse, l'alternative proposée peut contenir un danger non
vérifié. Un sentier sans source ni donnée reste admissible (`R-02`). Les pannes
suivent `P-16` et `P-17`. Une donnée manquante dans la grille générale n'écarte pas
le candidat (`P-7`).

## Cas

```gherkin
Étant donné un trajet choisi en aller-retour sur « La Possession → Mafate », dont un sentier est fermé
Et « Piton des Neiges », à 5 km, préféré à « Roche Écrite », à 30 km, si les deux sont disponibles
Et « P1 », un sentier du parcours « Piton des Neiges »
Et ces situations, testées séparément :
  | n° | situation de P1                                                              |
  | 1  | source en panne ; dernier état « ouvert » reçu il y a 49 h                   |
  | 2  | source en panne ; aucun état jamais reçu                                     |
  | 3  | source en panne ; dernier état « ouvert » reçu il y a 1 h                    |
  | 4  | source en panne ; dernier état « fermé » reçu il y a 1 h                     |
  | 5  | ouvert ; prévision de pluie absente au retour pour sa règle de sécurité      |
  | 6  | ouvert ; heure de passage inconnue pour sa règle de sécurité                 |
  | 7  | aucune source et aucun état jamais reçu ; règle non déclenchée               |
  | 8  | ouvert ; règle non déclenchée                                                |
Et une situation 9, où « P1 » est ouvert et « Roche Écrite » est fermé
Et dans la situation 9, la prévision de vent manque pour « Piton des Neiges », mais seulement dans la grille générale

Quand l'application choisit le trajet conseillé
Alors les résultats sont :
  | n°       | trajet conseillé | résultat pour « Piton des Neiges »                     |
  | 1 à 3    | Roche Écrite     | écarté : état de P1 inconnu                            |
  | 4        | Roche Écrite     | écarté : P1 est fermé                                  |
  | 5        | Roche Écrite     | écarté : règle de P1 non évaluable au retour           |
  | 6        | Roche Écrite     | écarté : règle de P1 non évaluable                     |
  | 7 et 8   | Piton des Neiges | admissible                                             |
  | 9        | Piton des Neiges | admissible, verdict « défavorable » et « incomplet »   |
```

## Données

| Élément | Valeur |
|---|---:|
| Instant du calcul | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| Passages sur `P1` | de 09h10 à 09h50 à l'aller et de 13h10 à 13h50 au retour, sauf dans la situation 6 |
| Règle de sécurité de `P1` | pluie prévue au-delà de 10 mm/h, à l'heure de passage ; règle de test marquée comme validée |
| Pluie prévue sur `P1` | 2 mm/h, sauf au retour dans la situation 5 |
| Verdict des candidats, sauf dans la situation 9 | « favorable » : le choix dépend seulement de la disponibilité et de la distance |
| Situation 9 | vent utilisé seulement par la grille générale ; toutes les règles de sécurité sont évaluables |
| Âge maximal d'un état | 24 h (paramètre de test) |
| Autres sentiers des candidats | ouverts et à jour, sans règle déclenchée ou non évaluable |
| Filtres | respectés par les deux candidats |
| Départs et arrivées des candidats | différents de ceux du trajet choisi |
| Forçages, alertes et vigilance | aucun |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Situation 1 | « Roche Écrite » | 49 h > 24 h : état de `P1` inconnu |
| Situation 2 | « Roche Écrite » | aucun état reçu et source en panne : inconnu (`P-16`) |
| Situation 3 | « Roche Écrite » | pendant une panne, « ouvert » n'est pas gardé, même après 1 h (`P-17`) |
| Situation 4 | « Roche Écrite » | pendant une panne, « fermé » est gardé : 1 h ≤ 24 h (`P-17`) |
| Situation 5 | « Roche Écrite » | l'aller est vérifié, mais pas le retour |
| Situation 6 | « Roche Écrite » | sans heure de passage, la règle n'est pas évaluable |
| Situation 7 | « Piton des Neiges » | sans source ni état reçu, `P1` est disponible par défaut ; 5 km < 30 km |
| Situation 8 | « Piton des Neiges » | les deux sont disponibles, et 5 km < 30 km |
| Situation 9 | « Piton des Neiges » | seule la grille générale est incomplète (`P-7`) ; « Roche Écrite » est fermé |

## Ce que ce cas ne vérifie pas

- les mêmes situations sur le trajet choisi, couvertes par `CASE-TRAIL-36` ;
- un sentier fermé ou une règle déclenchée sur un candidat, sauf pendant une panne : couverts par `CASE-TRAIL-27` ;
- le calcul du verdict avec une donnée manquante, couvert par `CASE-CALC-27` ;
- le classement complet des candidats, couvert par `CASE-TRAIL-59` ;
- le message si aucun candidat n'est valide, couvert par `CASE-TRAIL-31` ;
- l'état et la date détaillés pendant une panne, couverts par `CASE-TRAIL-21`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_37_candidat_non_verifiable_ecarte`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-37.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test fournit les données de `P1`, et pas directement la disponibilité du candidat.
- [ ] Le test vérifie le trajet conseillé et le motif qui écarte l'autre candidat dans la trace de calcul.
- [ ] La situation 8 prouve que « Piton des Neiges » est normalement préféré.
- [ ] Les situations 2 et 7 ont toutes les deux un sentier sans état reçu ; seule la source en panne les distingue.
- [ ] Les situations 3 et 4 ne diffèrent que par l'état reçu.
- [ ] La situation 5 prouve qu'une règle vérifiée seulement à l'aller ne suffit pas.
- [ ] Dans la situation 9, la donnée de vent manque vraiment et n'est utilisée par aucune règle de sécurité.
- [ ] Le test calcule le verdict de la situation 9 avec le moteur et vérifie qu'il est « défavorable » et « incomplet ».
- [ ] Le test échoue si un état inconnu ou une règle de sécurité non évaluable est volontairement accepté.
- [ ] Le test échoue si la situation 7 est volontairement traitée comme un état inconnu.
- [ ] Le test échoue si une donnée manquante dans la grille générale écarte volontairement le candidat.
- [ ] Le nom du test contient `CASE_TRAIL_37`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
