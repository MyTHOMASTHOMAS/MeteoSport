# CASE-TRAIL-74 — Alertes affichées sur l'écran du bon sentier

**Spécification :** `SPEC-TRAIL-08`
**Critère d'acceptation :** `AC-1` et `AC-4` (interface)
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'écran d'un sentier affiche toutes les alertes reçues pour ce sentier, ou aucune
si la liste est vide (`REQ-026`). Si cette règle casse, l'utilisateur peut manquer
un danger, ou voir l'alerte du sentier consulté juste avant. L'écran s'ouvre
directement, sans passer par un trajet (décision `P-11`).

## Cas

```gherkin
Étant donné un utilisateur connecté, qui n'a fait aucune recherche
Et ces réponses du serveur pour les pages de trois sentiers :
  | sentier | alertes reçues                        |
  | S4      | éboulement signalé, chute de pierres  |
  | S1      | aucune                                |
  | S6      | arbre tombé                           |

Quand l'utilisateur ouvre directement l'écran de « S4 », puis celui de « S1 », puis celui de « S6 »
Alors les alertes affichées sont :
  | écran | alertes                                  |
  | S4    | éboulement signalé et chute de pierres   |
  | S1    | aucune                                   |
  | S6    | arbre tombé                              |
Et chaque écran affiche le nom du bon sentier
Et aucune alerte de l'écran précédent n'est encore affichée
```

## Données

| Élément | Valeur |
|---|---:|
| Réponses du serveur | simulées, une par sentier |
| Noms affichés | « Sentier des Remparts » (`S4`), « Sentier du Plateau » (`S1`) et « Sentier des Crêtes » (`S6`), fictifs |
| Adresse de chaque écran | celle de la page du sentier concerné |
| Panel pilote | `S4` et `S1` dans le panel, `S6` hors panel |
| Recherche de trajet | aucune avant ou pendant le test |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Alertes affichées sur les trois écrans | 2, 0 et 1 | une pour chaque alerte reçue |
| Anciennes alertes encore affichées | 0 sur les écrans de `S1` et `S6` | chaque écran affiche seulement sa réponse |
| Noms de sentier affichés | 3 sur 3 | un par écran |
| Recherches de trajet envoyées | 0 | les écrans sont ouverts directement |

## Ce que ce cas ne vérifie pas

- le choix des alertes envoyées par le serveur, couvert par `CASE-TRAIL-46`, `CASE-TRAIL-47` et `CASE-TRAIL-49` ;
- l'absence de désactivation par une alerte, couverte par `CASE-TRAIL-48` ;
- les alertes affichées avec un trajet, couvertes par `CASE-TRAIL-75` ;
- l'ouverture de la page depuis le panneau d'un trajet : c'est un autre accès possible ;
- l'accès sans session, couvert par `CASE-AUTH-74` ;
- un message éventuel quand il n'y a pas d'alerte, les autres informations de la page et le détail des alertes, que la spec ne définit pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_74_alertes_affichees_pour_le_bon_sentier`
**Fichier :** web/tests/tests-composants/trail/case-trail-74.test.tsx

## Revue du test automatisé

- [ ] Le test ouvre chaque écran avec l'adresse du sentier, sans passer par un trajet.
- [ ] Le test passe d'un sentier à l'autre sans recharger entièrement l'application.
- [ ] Le test vérifie la liste complète des alertes visibles et le nom du sentier sur chaque écran.
- [ ] Pour `S1`, un message qui indique l'absence d'alerte est accepté, mais aucune alerte ne doit être affichée.
- [ ] Le passage de `S4` à `S1`, puis à `S6`, prouve que les anciennes alertes sont bien retirées.
- [ ] Le test vérifie qu'aucune recherche de trajet n'est envoyée.
- [ ] Le texte permet de reconnaître une alerte sans les couleurs ni les icônes.
- [ ] Le test échoue si seule la première alerte est volontairement affichée.
- [ ] Le test échoue si une alerte du sentier précédent reste volontairement affichée.
- [ ] Le test échoue si l'écran ne peut volontairement s'ouvrir qu'après une recherche, ou seulement pour un sentier du panel.
- [ ] Le nom du test contient `CASE_TRAIL_74`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
