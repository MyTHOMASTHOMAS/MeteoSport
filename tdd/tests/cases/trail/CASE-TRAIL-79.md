# CASE-TRAIL-79 — Suggestion sans résultat : contraintes et trace proche affichées

**Spécification :** `SPEC-TRAIL-04`
**Critère d'acceptation :** `AC-4` (interface) ; cas limites 1 et 7
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Si aucune trace ne correspond à la demande, l'écran affiche toutes les contraintes
reçues et la trace proche, si elle existe (`REQ-010`). Si cette règle casse,
l'utilisateur peut croire que cette trace respecte sa demande, ou ne pas savoir quoi
modifier. Plusieurs contraintes peuvent être reçues (`P-15`). La trace proche ne
devient le trajet choisi que si l'utilisateur choisit de la voir (`P-19`).

## Cas

```gherkin
Étant donné un utilisateur connecté, avec un ancien trajet affiché par « S7 » au début de chaque essai
Et ces réponses du serveur à une nouvelle suggestion, testées séparément :
  | n° | demande                          | contraintes           | trace proche                 |
  | 1  | de 40 à 50 km                    | distance              | S2, 32 km                    |
  | 2  | niveau « confirmé », de 6 à 8 h  | niveau et dénivelé    | S1, 20 km, durée de 4 h      |
  | 3  | de 40 à 50 km                    | dénivelé              | aucune                       |

Quand l'utilisateur lance chaque demande
Alors toutes les contraintes de la réponse sont affichées
Et aucune autre contrainte n'est affichée
Et le trajet et le tracé par « S7 » ne sont plus affichés

# Avec une trace proche
Alors « S2 » et sa distance, ou « S1 » et sa durée, sont présentées comme une trace proche dans les essais 1 et 2
Et cette trace n'est pas encore le trajet choisi
Quand l'utilisateur choisit de la voir
Alors elle est affichée comme trajet choisi, avec son tracé

# Sans trace proche
Alors l'essai 3 affiche un message indiquant qu'aucune trace proche n'a été trouvée
Et aucun tracé ni aucune action pour voir une trace proche n'est affiché
```

## Données

| Élément | Valeur |
|---|---:|
| Réponses du serveur | simulées, avec les contraintes et les traces du tableau |
| Autres critères | départ « A », aller simple, 08h00 (heure modifiée) |
| Dénivelé accepté | non saisi dans l'essai 1, 1 000 m dans les essais 2 et 3 |
| Difficulté maximale | non saisie |
| Ancien trajet | par `S7`, avec son tracé |
| États et alertes | `S1`, `S2` et `S7` ouverts, sans alerte |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Contraintes affichées | 1, 2 et 1 | toutes celles de chaque réponse |
| Traces proches proposées | 1, 1 et 0 | `S2`, `S1`, puis aucune |
| Trajets choisis affichés avant l'action de l'utilisateur | 0 sur 3 | la trace proche est seulement proposée |
| Trajets choisis après l'action | 1 dans les essais 1 et 2 | l'utilisateur a choisi de voir la trace |
| Tracés affichés dans l'essai 3 | 0 | ni `S7`, ni trace inventée |

## Ce que ce cas ne vérifie pas

- le calcul des contraintes et de la trace proche, couvert par `CASE-TRAIL-17` ;
- une recherche départ → arrivée sans résultat, couverte par `CASE-TRAIL-65` ;
- les erreurs de saisie de la suggestion, couvertes par `CASE-TRAIL-78` ;
- l'affichage d'une alerte avec un parcours proche, couvert par `CASE-TRAIL-75` ;
- une suggestion valide devenue trajet choisi, couverte côté serveur par `CASE-TRAIL-44` ;
- l'ordre des contraintes et la formulation exacte des messages.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_79_suggestion_sans_resultat_affichee`
**Fichier :** web/tests/tests-composants/trail/case-trail-79.test.tsx

## Revue du test automatisé

- [ ] Le test vérifie que `S7` et son tracé sont bien affichés avant chaque demande.
- [ ] Le test lance les trois demandes depuis le formulaire, sans changer directement l'état de la page.
- [ ] Le test vérifie la liste complète des contraintes et les informations de la trace proche.
- [ ] Le test distingue la trace proche d'un trajet choisi avant l'action de l'utilisateur.
- [ ] Le test utilise l'action proposée pour voir la trace et simule, si nécessaire, la réponse du serveur.
- [ ] Après cette action, le test vérifie le trajet choisi et les données de tracé reçues par la carte.
- [ ] Dans l'essai 3, la carte est absente ou ne reçoit aucun tracé, et aucune action ne permet de voir une trace.
- [ ] Le test échoue si seule la première contrainte de l'essai 2 est volontairement affichée.
- [ ] Le test échoue si la trace proche devient volontairement le trajet choisi sans action de l'utilisateur.
- [ ] Le test échoue si l'ancien trajet reste volontairement affiché.
- [ ] Le test échoue si un tracé est volontairement affiché dans l'essai 3.
- [ ] Le nom du test contient `CASE_TRAIL_79`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
