# CASE-TRAIL-76 — Avertissement affiché pour un trajet conseillé à risque

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-14` (interface) ; cas limite 12
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un trajet conseillé peut être « à risque » s'il n'existe pas de meilleur candidat
(`REQ-029`, `R-19`, décision de l'équipe). Un avertissement doit alors
l'accompagner. Si cette règle casse, l'utilisateur peut croire que ce parcours est
sûr parce que l'application le lui conseille.

## Cas

```gherkin
Étant donné un utilisateur connecté
Et ces réponses du serveur, affichées l'une après l'autre, avec un trajet choisi toujours « à risque » :
  | n° | trajet conseillé  | verdict du trajet conseillé |
  | 1  | Piton des Neiges  | à risque                    |
  | 2  | Roche Écrite      | favorable                   |
  | 3  | Roche Écrite      | défavorable                 |
  | 4  | aucun             | aucun                       |

Quand l'écran du trajet choisi affiche chaque réponse
Alors l'avertissement est affiché avec « Piton des Neiges » pour la réponse 1, sans changer d'onglet
Et il n'est pas affiché pour les réponses 2 à 4
Quand l'utilisateur ouvre le détail du trajet conseillé pour les réponses 1 à 3
Alors l'avertissement est affiché avec « Piton des Neiges » pour la réponse 1
Et il n'est pas affiché pour les réponses 2 et 3
Et l'utilisateur peut toujours choisir de valider chaque trajet conseillé
```

## Données

| Élément | Valeur |
|---|---:|
| Réponses du serveur | simulées ; la première contient l'avertissement |
| Trajet choisi dans les réponses 1 à 3 | `S2`, un sentier fermé du panel, verdict « à risque » |
| Trajet choisi dans la réponse 4 | `S3`, ouvert, verdict « à risque » à cause du vent |
| Vigilance et alertes de l'administrateur | aucune |
| Taille de l'écran | mobile, 360 px de large |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Avertissements sur l'écran du trajet choisi | 1, 0, 0 et 0 | seulement quand le trajet conseillé est « à risque » |
| Avertissements dans le détail du trajet conseillé | 1, 0 et 0 | même règle pour les réponses 1 à 3 |
| Avertissements de ce type rattachés au trajet choisi | 0 sur 4 | son verdict « à risque » ne suffit pas |
| Trajets conseillés qui peuvent être validés | 3 sur 3 | l'avertissement ne bloque pas l'action |

## Ce que ce cas ne vérifie pas

- le classement en dernier recours et l'avertissement dans le résultat, couverts par `CASE-TRAIL-59` ;
- l'affichage des verdicts, couvert par `CASE-TRAIL-60` ;
- l'alerte prioritaire de vigilance ; ses données sont couvertes par `CASE-TRAIL-58` et `CASE-CALC-25` ;
- la confirmation demandée pour valider un trajet qui n'est pas favorable, couverte par `CASE-GPX-03` ;
- la formulation exacte de l'avertissement, les couleurs et les icônes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_76_avertissement_du_trajet_conseille_a_risque`
**Fichier :** web/tests/tests-composants/trail/case-trail-76.test.tsx

## Revue du test automatisé

- [ ] Le test affiche les quatre réponses dans l'ordre, sans recharger entièrement l'application.
- [ ] Si le trajet conseillé demande un second appel, le test simule aussi cette réponse.
- [ ] Le test vérifie que l'avertissement de la réponse 1 est visible avant tout changement d'onglet.
- [ ] Le test distingue l'avertissement du simple verdict « à risque ».
- [ ] Le test vérifie que l'avertissement est rattaché au trajet conseillé, et non au trajet choisi.
- [ ] Après la réponse 1, les trois autres prouvent que l'ancien avertissement a disparu.
- [ ] Le test ouvre le détail avec l'action proposée à l'écran et vérifie l'action de validation.
- [ ] Le texte permet de comprendre l'avertissement sans les couleurs ni les icônes.
- [ ] Le test échoue si l'avertissement est volontairement absent de l'un des deux écrans de la réponse 1.
- [ ] Le test échoue si l'avertissement dépend volontairement du verdict du trajet choisi.
- [ ] Le test échoue si l'avertissement bloque volontairement l'action de validation.
- [ ] Le nom du test contient `CASE_TRAIL_76`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
