# CASE-TRAIL-65 — Contraintes et parcours proche affichés à l'écran

**Spécification :** `SPEC-TRAIL-03`
**Critère d'acceptation :** `AC-3` et `AC-4` (interface) ; cas limites 1 et 2
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Sans itinéraire valide, l'écran affiche toutes les contraintes bloquantes et le
parcours proche proposé (`REQ-003`). S'il n'y a pas de parcours proche, il affiche
seulement les contraintes et un message, sans tracé (`R-01`). Si cette règle casse,
l'utilisateur ne sait pas quoi modifier, ou croit qu'un itinéraire existe. Le
parcours proche ne devient le trajet choisi que si l'utilisateur choisit de le voir
(décision `P-19`).

## Cas

```gherkin
Étant donné un utilisateur connecté, avec un ancien trajet affiché par « S7 »

# Avec un parcours proche
Quand il lance une nouvelle recherche et que le serveur renvoie deux contraintes et un parcours proche
Alors les contraintes « dénivelé accepté » et « difficulté maximale » sont affichées
Et le dénivelé minimal nécessaire de 1 800 m est affiché
Et le parcours par « S9 » est présenté comme un parcours proche, avec 900 m de dénivelé positif
Et l'ancien trajet par « S7 » n'est plus affiché
Quand l'utilisateur choisit de voir ce parcours
Alors le parcours par « S9 » est affiché comme trajet choisi

# Sans parcours proche
Étant donné un nouvel utilisateur connecté, avec le même ancien trajet affiché par « S7 »
Quand il lance une nouvelle recherche et que le serveur renvoie une contrainte, sans parcours proche
Alors la contrainte « points non reliés » est affichée
Et un message indique qu'aucun parcours proche n'a été trouvé
Et aucun tracé n'est affiché, ni pour la nouvelle recherche ni pour l'ancien trajet
Et aucune action ne permet de voir un parcours proche
```

## Données

| Élément | Valeur |
|---|---:|
| Ancien trajet | de `D` à `E`, par `S7`, avec son tracé |
| Première réponse simulée | dénivelé accepté et difficulté maximale, minimum de 1 800 m, parcours proche par `S9` |
| Parcours proche | de `A` à `N`, par `S9` : 5 km, 900 m de dénivelé positif, « moyen » |
| Critères de la première recherche | de `A` à `B`, aller simple, dénivelé accepté de 1 000 m, difficulté maximale « moyen » |
| Seconde réponse simulée | points non reliés, aucun parcours proche |
| Critères de la seconde recherche | de `A` à `C`, aller simple, dénivelé accepté de 1 000 m, sans difficulté maximale |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Contraintes affichées | 2, puis 1 | toutes celles de chaque réponse |
| Dénivelé minimal affiché | 1 800 m, puis aucun | seule la première réponse en contient un |
| Parcours proches proposés | 1, puis 0 | `S9`, puis aucun |
| Trajets choisis affichés avant l'action de l'utilisateur | 0 dans les deux essais | une recherche bloquée n'a pas de trajet choisi |
| Trajet choisi après l'action | 1, par `S9` | l'utilisateur a choisi de voir le parcours proche |
| Tracés affichés sans parcours proche | 0 | ni ancien trajet, ni ligne entre `A` et `C` |

## Ce que ce cas ne vérifie pas

- la détection des contraintes, couverte par `CASE-TRAIL-11`, `CASE-TRAIL-12` et `CASE-TRAIL-38` à `CASE-TRAIL-40` ;
- l'absence de tracé dans le résultat du calcul, couverte par `CASE-TRAIL-13` ;
- les alertes et le trajet conseillé du parcours proche, couverts par `CASE-TRAIL-50` et `CASE-TRAIL-64` ;
- les erreurs de saisie du formulaire, couvertes par `CASE-TRAIL-62` ;
- les contraintes du mode suggestion à l'écran, couvertes par `CASE-TRAIL-79` ;
- l'ordre des contraintes et la formulation exacte des messages.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_65_contraintes_et_parcours_proche_affiches`
**Fichier :** web/tests/tests-composants/trail/case-trail-65.test.tsx

## Revue du test automatisé

- [ ] Le test vérifie que `S7` et son tracé sont bien affichés avant chaque nouvelle recherche.
- [ ] Le test lance les recherches depuis l'écran, sans changer directement l'état de la page.
- [ ] Le test vérifie que chaque contrainte, le minimum et le parcours proche sont lisibles à l'écran.
- [ ] Le test distingue le parcours proche d'un trajet choisi avant l'action de l'utilisateur.
- [ ] Le test utilise l'action proposée pour voir le parcours proche et simule, si nécessaire, la réponse du serveur.
- [ ] Le test vérifie les informations du parcours et les données de tracé reçues par la carte.
- [ ] Sans parcours proche, le test vérifie que la carte est absente ou ne reçoit aucun tracé.
- [ ] Le test vérifie qu'aucune action pour voir un parcours proche n'est proposée dans ce cas.
- [ ] Le test échoue si seule la première contrainte est volontairement affichée.
- [ ] Le test échoue si l'ancien trajet reste volontairement affiché.
- [ ] Le test échoue si le parcours proche est volontairement présenté comme le trajet choisi avant l'action de l'utilisateur.
- [ ] Le test échoue si une ligne entre le départ et l'arrivée est volontairement affichée.
- [ ] Le nom du test contient `CASE_TRAIL_65`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
