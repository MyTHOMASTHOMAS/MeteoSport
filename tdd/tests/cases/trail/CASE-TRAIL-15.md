# CASE-TRAIL-15 — Suggestion par niveau selon la durée, pas la cotation

**Spécification :** `SPEC-TRAIL-04`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le niveau choisi fixe une plage de durée pour toute la sortie (`REQ-010`,
`REQ-005`) : c'est une extension de l'équipe. Il n'agit jamais sur la cotation
(`R-20`). Seule une difficulté maximale saisie peut écarter une trace trop
difficile. Si cette règle casse, la sortie peut être trop longue, ou des traces
peuvent être écartées à tort. La VMA sert à estimer la durée, même si l'utilisateur
choisit un autre niveau que le sien.

## Cas

```gherkin
Étant donné quatre sentiers plats qui partent de « A » :
  | sentier | longueur | cotation  |
  | S1      | 10 km    | difficile |
  | S2      | 20 km    | moyen     |
  | S3      | 35 km    | facile    |
  | S4      | 11 km    | facile    |
Et ces plages de durée pour toute la sortie :
  | niveau        | durée minimale | durée maximale |
  | débutant      | 1 h            | 3 h            |
  | intermédiaire | 3 h            | 5 h            |
  | confirmé      | 6 h            | 8 h            |

Quand l'utilisateur demande une trace par niveau depuis « A » :
  | n° | VMA     | niveau choisi | type         | difficulté maximale |
  | 1  | 10 km/h | débutant      | aller simple | aucune              |
  | 2  | 10 km/h | intermédiaire | aller simple | aucune              |
  | 3  | 10 km/h | confirmé      | aller simple | aucune              |
  | 4  | 10 km/h | débutant      | aller simple | moyen               |
  | 5  | 10 km/h | intermédiaire | aller-retour | aucune              |
  | 6  | 20 km/h | débutant      | aller simple | aucune              |
Alors une seule trace est suggérée pour chaque demande :
  | n° | trace | durée estimée de toute la sortie |
  | 1  | S1    | 2 h                              |
  | 2  | S2    | 4 h                              |
  | 3  | S3    | 7 h                              |
  | 4  | S4    | 2 h 12                           |
  | 5  | S1    | 4 h                              |
  | 6  | S2    | 2 h                              |
Et le niveau choisi et la VMA ne changent la cotation d'aucun sentier
```

## Données

| Élément | Valeur |
|---|---:|
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Jonction déclarée | `A`, commune aux quatre sentiers |
| Dénivelé positif et négatif | 0 m pour tous les sentiers |
| Plages de durée | paramètres de test ; valeurs réelles à fixer à la recette |
| Vitesse de test | 50 % de la VMA pour tous les niveaux : 5 km/h pour 10 km/h, 10 km/h pour 20 km/h |
| Paliers de VMA de test | « débutant » pour 10 km/h et « confirmé » pour 20 km/h |
| Dénivelé accepté | non saisi : ce filtre est facultatif |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Durées à 5 km/h : `S1`, `S2`, `S3`, `S4` | 2 h, 4 h, 7 h et 2 h 12 | 10 ÷ 5, 20 ÷ 5, 35 ÷ 5 et 11 ÷ 5 |
| Demande 1 | `S1` | 2 h est au milieu de la plage de 1 à 3 h ; la cotation « difficile » n'a pas d'effet |
| Demandes 2 et 3 | `S2`, puis `S3` | seules durées dans les plages de 3 à 5 h et de 6 à 8 h |
| Demande 4 | `S4` | `S1` dépasse la difficulté saisie ; 1 ≤ 2,2 ≤ 3 |
| Demande 5 | `S1`, 20 km aller-retour | 2 × 2 = 4 h, au milieu de la plage ; `S2` dure 8 h et `S4` 4 h 24 |
| Durées à 10 km/h : `S1`, `S2`, `S3`, `S4` | 1 h, 2 h, 3 h 30 et 1 h 06 | longueur ÷ 10 |
| Demande 6 | `S2` | 2 h est au milieu de la plage du niveau « débutant » choisi, et non du niveau « confirmé » tiré de la VMA |

## Ce que ce cas ne vérifie pas

- le niveau pré-rempli et modifiable à l'écran, couvert par `CASE-TRAIL-16` et `CASE-TRAIL-66` ;
- le palier donné par la VMA, couvert par `CASE-CALC-06` ;
- l'effet du dénivelé sur la durée, couvert par `CASE-CALC-02` ;
- le choix général entre plusieurs traces et les égalités, couverts par `CASE-TRAIL-51` ;
- l'absence de trace dans la plage, couverte par `CASE-TRAIL-17` ;
- le contrôle des plages dans les paramètres, qui relève de `SPEC-ARCH-05` ;
- l'effet réel du palier sur l'allure, couvert par `CASE-CALC-05`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_15_suggestion_par_niveau_selon_la_duree`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-15.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test fournit les paliers, les plages et la règle de vitesse dans les paramètres.
- [ ] Le test laisse le moteur calculer les durées, sans les fournir directement.
- [ ] Le test vérifie la trace, sa durée avant arrondi et sa cotation.
- [ ] La demande 1 prouve que « débutant » n'écarte pas un sentier « difficile ».
- [ ] La demande 4 ne diffère de la demande 1 que par la difficulté maximale.
- [ ] La demande 5 prouve que la durée du retour compte.
- [ ] La demande 6 utilise le niveau « débutant », différent du palier de la VMA, mais la vitesse liée à cette VMA.
- [ ] Le test échoue si le niveau ou la VMA agit volontairement sur la cotation.
- [ ] Le test échoue si la plage du palier de la VMA remplace volontairement celle du niveau choisi.
- [ ] Le test échoue si la difficulté maximale ou la durée du retour est volontairement ignorée.
- [ ] Le nom du test contient `CASE_TRAIL_15`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
