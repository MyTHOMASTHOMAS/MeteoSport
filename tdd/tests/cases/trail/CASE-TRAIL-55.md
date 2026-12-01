# CASE-TRAIL-55 — Référence publique et validation de chaque règle de sécurité

**Spécification :** `SPEC-TRAIL-05`
**Critère d'acceptation :** `AC-10`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Chaque règle de sécurité du panel pilote cite une référence publique et a été
validée par le client à la recette (`R-05`, `REQ-023`). Si cette règle casse, un
sentier peut être ouvert ou désactivé avec un seuil que personne n'a validé.
Jusqu'à la recette, ce test reste marqué `todo` (décision `P-12`).

## Cas

```gherkin
Étant donné la liste de toutes les règles de sécurité du panel pilote
Et le document « tdd/docs/regles-calcul.md », complété après la recette

# Document réel
Quand on compare les règles du panel à celles du document
Alors chacun des 3 parcours pilotes a au moins une règle de sécurité
Et chaque règle du panel figure une seule fois dans le document
Et chaque règle de sécurité du document existe dans le panel
Et chaque règle cite une référence publique avec son titre et de quoi la retrouver
Et chaque règle indique la date de sa validation par le client à la recette

# Le contrôle détecte les erreurs
Étant donné un petit document de test complet pour deux règles
Quand on contrôle ce document
Alors il est accepté
Quand on contrôle séparément des copies contenant chacune une de ces erreurs :
  | n° | erreur                                           |
  | 1  | une règle du panel est absente                   |
  | 2  | une règle figure deux fois                       |
  | 3  | une règle du document n'existe pas dans le panel |
  | 4  | une référence publique est vide                  |
  | 5  | une référence vaut « à définir »                 |
  | 6  | une date de validation est vide                  |
  | 7  | une date de validation vaut « à valider »        |
Alors chaque copie est refusée et le résultat nomme la règle concernée
```

## Données

| Élément | Valeur |
|---|---:|
| Document réel | `tdd/docs/regles-calcul.md` (`ADR-008`, point 9), à créer avant la recette |
| Liste des règles du panel | fichier utilisé pour importer les critères des sentiers pilotes |
| Parcours pilotes | « La Possession → Mafate », « Roche Écrite » et « Piton des Neiges » |
| Règles du panel | nombre N, lu dans cette liste |
| Document de test | règles `T1` et `T2`, chacune avec une référence et une date de validation fictives |
| Éléments pour retrouver une référence | adresse du document ou identifiant de publication |
| Copies contenant une erreur | 7, gardées seulement dans le test |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Parcours avec au moins une règle | 3 sur 3 | un par parcours pilote |
| Règles du panel trouvées dans le document réel | N sur N, avec N > 0 | une fois chacune |
| Règles de sécurité du document absentes du panel | 0 | les deux listes sont identiques |
| Références publiques et dates de validation complètes | N sur N pour chacune | aucune valeur vide ou provisoire |
| Document de test complet | accepté | 2 règles, 2 références et 2 dates |
| Copies incorrectes | 7 refusées sur 7 | une erreur par copie |

## Ce que ce cas ne vérifie pas

- la qualité scientifique d'une référence et le choix des seuils, relus par l'équipe et le client à la recette ;
- l'accord réel du client : le test vérifie seulement que la date est enregistrée ;
- l'accès en ligne aux références, car les tests n'utilisent pas internet ;
- les règles de `CALC`, couvertes par `CASE-CALC-36` ;
- le statut de validation et l'activation d'une règle dans le référentiel, couverts par `CASE-REF-30` ;
- la mise en forme exacte du document.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_55_reference_et_validation_de_chaque_regle`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-55.test.ts

## Revue du test automatisé

- [ ] Jusqu'à la recette, les contrôles du document réel sont marqués `todo`, et `npm run tracabilite` le signale.
- [ ] Avant de clore `AC-10`, l'équipe retire `todo` et vérifie que tous les contrôles réussissent.
- [ ] Le test lit la liste du panel ; il ne copie pas les identifiants ou le nombre de règles dans son code.
- [ ] Le test échoue si la liste du panel est vide ou si l'un des 3 parcours n'a aucune règle.
- [ ] Le test compare les deux listes dans les deux sens et détecte les doublons.
- [ ] Le contrôle refuse les valeurs vides ou provisoires, comme « à définir » et « à valider ».
- [ ] Le même contrôle est utilisé pour le document réel et les documents de test.
- [ ] Chaque copie incorrecte ne contient qu'une erreur, et le résultat nomme la règle concernée.
- [ ] Le test n'appelle aucune adresse internet.
- [ ] Le test échoue si le contrôle d'une référence ou d'une date est volontairement supprimé.
- [ ] Le test échoue si une règle absente, en double ou inconnue est volontairement acceptée.
- [ ] Le nom du test contient `CASE_TRAIL_55`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
