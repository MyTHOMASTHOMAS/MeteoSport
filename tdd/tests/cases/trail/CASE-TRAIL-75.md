# CASE-TRAIL-75 — Alertes de l'administrateur affichées avec les trajets

**Spécification :** `SPEC-TRAIL-05`
**Critère d'acceptation :** `AC-6` (interface) ; `AC-7` de `SPEC-TRAIL-03`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Les alertes de l'administrateur sont affichées avec le bon sentier, dans le trajet
choisi, le trajet conseillé et un parcours proche (`REQ-026`, `R-11`). Si cette
règle casse, l'utilisateur peut partir sans connaître un danger déjà signalé, ou
croire qu'il concerne un autre sentier. Une alerte ne change pas l'état affiché
(`R-02`).

## Cas

```gherkin
Étant donné un utilisateur connecté

# Trajet choisi et trajet conseillé
Étant donné une réponse du serveur avec ces deux trajets :
  | trajet       | sentier | état   | alertes de l'administrateur  |
  | choisi       | S1      | ouvert | travaux, chute de pierres    |
  | choisi       | S2      | fermé  | aucune                       |
  | conseillé    | S4      | ouvert | éboulement signalé           |
Quand l'utilisateur affiche le trajet choisi
Alors « travaux » et « chute de pierres » sont affichées avec « S1 »
Et « S2 » porte son alerte de fermeture, mais aucune alerte de l'administrateur
Et « S1 » est toujours affiché comme ouvert
Quand il affiche le détail du trajet conseillé
Alors « éboulement signalé » est affichée avec « S4 »
Et « S4 » est toujours affiché comme ouvert

# Parcours proche
Étant donné une nouvelle recherche bloquée, avec un parcours proche par « S8 »
Quand l'utilisateur choisit de voir ce parcours, dont « S8 » porte l'alerte « arbre tombé »
Alors « arbre tombé » est affichée avec « S8 »
Et aucune alerte des trajets précédents n'est encore affichée

# Trajet sans alerte
Étant donné une nouvelle recherche, avec un trajet choisi par « S9 », sans alerte
Quand ce trajet est affiché
Alors aucune alerte de l'administrateur n'est affichée
```

## Données

| Élément | Valeur |
|---|---:|
| Réponses du serveur | simulées ; elles contiennent les états et les alertes de chaque sentier |
| Trajet choisi de la première réponse | `S1`, puis `S2` |
| Trajet conseillé | « Roche Écrite », par `S4` |
| Parcours proche | `S8`, ouvert |
| Dernier trajet choisi | `S9`, ouvert |
| Vigilance | aucune |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Alertes de l'administrateur sur `S1` et `S2` | 2 et 0 | la fermeture de `S2` est une autre sorte d'alerte |
| Alertes de l'administrateur sur `S4` | 1 | « éboulement signalé » |
| Alertes de l'administrateur avec le parcours proche | 1 | « arbre tombé » seulement |
| Alertes de l'administrateur avec le dernier trajet | 0 | `S9` n'a aucune alerte |
| Sentiers fermés | 1 | seulement `S2` ; les alertes ne changent pas l'état de `S1`, `S4` et `S8` |

## Ce que ce cas ne vérifie pas

- les alertes envoyées par le serveur, couvertes par `CASE-TRAIL-34` pour les deux trajets et par `CASE-TRAIL-50` pour le parcours proche ;
- l'alerte détaillée de fermeture ou de désactivation, couverte par `CASE-TRAIL-68` ;
- les alertes sur la page d'un sentier, couvertes par `CASE-TRAIL-74` ;
- l'affichage des contraintes d'une recherche bloquée, couvert par `CASE-TRAIL-65` ;
- une alerte qui se termine pendant l'affichage du trajet, que la spec ne définit pas ;
- le détail des alertes, la mise en page, les couleurs et les icônes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_75_alertes_affichees_avec_les_trajets`
**Fichier :** web/tests/tests-composants/trail/case-trail-75.test.tsx

## Revue du test automatisé

- [ ] Le test affiche les réponses dans l'ordre, sans recharger entièrement l'application.
- [ ] Si un trajet demande un autre appel, le test simule aussi cette réponse.
- [ ] Le test cherche chaque alerte dans la partie de l'écran propre à son sentier.
- [ ] Le test vérifie toutes les alertes de `S1`, et pas seulement la première.
- [ ] Pour `S2`, le test distingue l'alerte de fermeture d'une alerte de l'administrateur.
- [ ] Le test ouvre le trajet conseillé et le parcours proche avec les actions de l'écran.
- [ ] Le texte permet de reconnaître une alerte sans les couleurs ni les icônes.
- [ ] Le test échoue si les alertes sont volontairement masquées dans l'un des trois trajets.
- [ ] Le test échoue si une alerte est volontairement rattachée au mauvais sentier ou change son état.
- [ ] Le test échoue si une alerte du trajet précédent reste volontairement affichée.
- [ ] Le nom du test contient `CASE_TRAIL_75`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
