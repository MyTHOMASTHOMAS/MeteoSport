# CASE-TRAIL-31 — Aucun candidat valide : message sans tracé inventé

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-6` ; cas limite 1
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Si aucun parcours pilote ne convient, l'application le dit et ne propose aucun
autre tracé (`REQ-008`, `R-01`). Si cette règle casse, elle peut conseiller un
parcours dangereux, trop difficile ou hors du panel, alors qu'elle doit offrir une
alternative plus sûre.

## Cas

```gherkin
Étant donné un trajet choisi par « M1 », un sentier fermé du parcours « La Possession → Mafate »
Et « X1 », un sentier ouvert et facile, mais hors panel
Et un dénivelé accepté de 1 000 m et une difficulté maximale « moyen »
Et ces situations des deux autres parcours pilotes, testées séparément :
  | n° | Roche Écrite                         | Piton des Neiges                          |
  | 1  | un sentier fermé                     | une règle de sécurité déclenchée          |
  | 2  | 1 001 m de dénivelé positif          | un sentier « difficile »                  |
  | 3  | un sentier à état inconnu            | une règle de sécurité non évaluable       |
  | 4  | un sentier fermé                     | 1 200 m de dénivelé positif               |
  | 5  | disponible et conforme aux filtres   | un sentier fermé                          |

Quand l'application choisit le trajet conseillé
Alors les essais 1 à 4 donnent le message « aucun trajet conseillé disponible »
Et aucun de ces quatre résultats ne contient de trajet conseillé ni de tracé pour celui-ci
Et l'essai 5 donne « Roche Écrite », sans message d'absence
Et le trajet choisi par « M1 » est présent et inchangé dans les cinq résultats
```

## Données

| Élément | Valeur |
|---|---:|
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Caractéristiques non indiquées dans le tableau | 800 m de dénivelé positif, « moyen », sentiers disponibles, verdict « favorable » |
| `M1` | dans le panel ; il écarte le parcours « La Possession → Mafate » dans tous les essais |
| `X1` | 200 m de dénivelé positif, « facile », proche du départ, verdict « favorable » |
| État inconnu de l'essai 3 | source en panne, dernier état « ouvert » périmé |
| Type de sortie | aller simple |
| Alertes et vigilance | aucune |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Candidats valides dans les essais 1 à 4 | 0 sur 2 | chaque candidat a au moins un motif qui l'écarte |
| Essai 2 | aucun candidat | 1 001 > 1 000 et « difficile » > « moyen » |
| Essai 4 | aucun candidat | un sentier est fermé, et 1 200 > 1 000 |
| Essai 5 | « Roche Écrite » | 800 ≤ 1 000 et « moyen » ≤ « moyen » |
| Trajets passant par `X1` | 0 sur 5 | hors panel, même s'il respecte les filtres |
| Résultats contenant le trajet choisi | 5 sur 5 | l'absence d'alternative ne le supprime pas |

## Ce que ce cas ne vérifie pas

- un sentier désactivé seulement hors panel, couvert par `CASE-TRAIL-29` ;
- le détail de chaque motif, couvert par `CASE-TRAIL-27`, `CASE-TRAIL-28` et `CASE-TRAIL-37` ;
- un candidat disponible mais « à risque », couvert par `CASE-TRAIL-59` ;
- les alertes du trajet choisi, couvertes par `CASE-TRAIL-08` ;
- le message et l'absence de tracé conseillé à l'écran, couverts par `CASE-TRAIL-73` ;
- la formulation exacte du message.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_31_aucun_candidat_aucun_trace`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-31.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test vérifie le type de message, sans comparer toute sa formulation.
- [ ] Le test distingue ce message de « trajet conseillé non disponible pour ce parcours ».
- [ ] Pour les essais 1 à 4, aucune partie du résultat ne contient de tracé conseillé.
- [ ] Le test compare le trajet choisi avant et après chaque essai.
- [ ] `X1` reste disponible et respecte les filtres dans les cinq essais.
- [ ] L'essai 5 prouve que le moteur peut proposer « Roche Écrite » quand il convient.
- [ ] Le test échoue si l'un des motifs d'exclusion est volontairement ignoré.
- [ ] Le test échoue si `X1` est volontairement proposé faute de candidat.
- [ ] Le test échoue si un candidat incomplet ou non conforme est volontairement proposé en dernier recours.
- [ ] Le test échoue si le trajet choisi est volontairement supprimé.
- [ ] Le nom du test contient `CASE_TRAIL_31`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
