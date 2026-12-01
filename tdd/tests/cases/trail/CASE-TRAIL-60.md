# CASE-TRAIL-60 — Verdicts des deux trajets visibles sur le même écran

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-15`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Le verdict est affiché à côté du trajet choisi et, s'il existe, du trajet conseillé
(`REQ-008`, `REQ-029`, décision de l'équipe). Si cette règle casse, l'utilisateur ne
peut pas comparer les deux trajets, ou peut attribuer un verdict au mauvais trajet.
Les deux verdicts sont visibles sur l'écran du trajet choisi, même si le détail du
trajet conseillé est dans un autre onglet (décision `P-10`).

## Cas

```gherkin
Étant donné un utilisateur connecté
Et ces réponses du serveur, affichées séparément :
  | n° | verdict du trajet choisi | trajet conseillé, avec son verdict |
  | 1  | à risque                 | Roche Écrite : favorable           |
  | 2  | à risque                 | Roche Écrite : défavorable         |
  | 3  | à risque                 | Roche Écrite : à risque            |
  | 4  | favorable                | aucun                              |
  | 5  | défavorable              | aucun                              |

Quand l'écran du trajet choisi s'affiche
Alors le verdict du trajet choisi est affiché avec ce trajet
Et dans les essais 1 à 3, un bloc « Trajet conseillé » affiche « Roche Écrite » et son verdict
Et dans ces trois essais, les deux verdicts sont visibles sans changer d'onglet
Et dans les essais 4 et 5, aucun bloc ni verdict de trajet conseillé n'est affiché

Quand l'utilisateur ouvre le détail du trajet conseillé dans les essais 1 à 3
Alors le verdict de « Roche Écrite » est affiché avec ce trajet
```

## Données

| Élément | Valeur |
|---|---:|
| Réponses du serveur | simulées, avec les trajets et les verdicts du tableau |
| Trajet choisi dans les essais 1 à 3 | « La Possession → Mafate », avec un sentier fermé |
| Trajet choisi dans les essais 4 et 5 | même trajet, sans sentier désactivé |
| Trajet conseillé | « Roche Écrite », par un autre sentier |
| Alerte prioritaire | aucune |
| Taille de l'écran | mobile, 360 px de large |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Verdicts sur l'écran du trajet choisi | 2, 2, 2, 1 et 1 | 1 pour le trajet choisi + 1 s'il y a un trajet conseillé |
| Verdicts du trajet conseillé | « favorable », « défavorable » et « à risque » | essais 1 à 3 |
| Verdicts du trajet choisi | « à risque » trois fois, puis « favorable » et « défavorable » | essais 1 à 5 |
| Verdicts de trajet conseillé dans les essais 4 et 5 | 0 | aucun trajet conseillé |
| Changements d'onglet pour voir les deux verdicts | 0 | le bloc est sur l'écran du trajet choisi |

## Ce que ce cas ne vérifie pas

- le calcul des verdicts, couvert par `CASE-CALC-21` ;
- la mention « indicatif, sentier non calibré » ; son calcul est couvert par `CASE-CALC-24` ;
- l'affichage de l'avertissement d'un trajet conseillé « à risque », couvert par `CASE-TRAIL-76` ;
- l'alerte prioritaire de vigilance ; ses données sont couvertes par `CASE-TRAIL-58` et `CASE-CALC-25` ;
- les messages quand il n'y a pas de trajet conseillé, couverts par `CASE-TRAIL-73` ;
- l'absence d'ajustement du trajet conseillé, couverte par `CASE-TRAIL-72` ;
- la mise en page exacte, les couleurs et les icônes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_60_verdicts_des_deux_trajets_visibles`
**Fichier :** web/tests/tests-composants/trail/case-trail-60.test.tsx

## Revue du test automatisé

- [ ] Le test affiche chaque réponse simulée séparément.
- [ ] Si l'écran demande le trajet conseillé par un second appel, le test simule aussi cette réponse.
- [ ] Le test cherche chaque verdict dans la partie de l'écran propre à son trajet.
- [ ] Le test vérifie que les deux verdicts ne sont pas masqués avant tout changement d'onglet.
- [ ] Les deux verdicts sont différents dans les essais 1 et 2, pour repérer une inversion.
- [ ] Dans l'essai 3, les deux verdicts sont identiques et apparaissent bien deux fois.
- [ ] Le test ouvre le détail du trajet conseillé comme le ferait l'utilisateur.
- [ ] Les essais 4 et 5 vérifient l'absence du bloc, et pas seulement celle de son verdict.
- [ ] Le texte permet de comprendre chaque verdict sans les couleurs ni les icônes.
- [ ] Le test échoue si l'un des verdicts est volontairement masqué, inversé ou recalculé par l'écran.
- [ ] Le test échoue s'il faut volontairement changer d'onglet pour voir le verdict du trajet conseillé.
- [ ] Le nom du test contient `CASE_TRAIL_60`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
