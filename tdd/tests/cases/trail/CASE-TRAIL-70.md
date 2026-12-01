# CASE-TRAIL-70 — Cotations et difficulté du parcours à l'écran

**Spécification :** `SPEC-TRAIL-06`
**Critère d'acceptation :** `AC-1` et `AC-3` (interface) ; cas limites 1 et 2
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'écran affiche la cotation de chaque sentier et la difficulté du parcours
(`REQ-006`). Par décision de l'équipe, il explique que cette difficulté est déduite
et signale les cotations manquantes. Si cette règle casse, l'utilisateur peut la
prendre pour une cotation officielle de tout le parcours, ou croire qu'elle est
complète.

## Cas

```gherkin
Étant donné un utilisateur connecté
Et ces réponses du serveur, affichées séparément :
  | n° | cotations des sentiers                          | difficulté du parcours |
  | 1  | S1 « moyen », S2 « difficile »                  | difficile              |
  | 2  | S1 « moyen », S3 sans cotation                  | moyen, calcul partiel  |
  | 3  | S3 sans cotation, S4 sans cotation              | non renseignée         |

Quand chaque trajet choisi est affiché
Alors chaque sentier affiche sa cotation, ou « cotation non renseignée » si elle est absente
Et la difficulté affichée est « difficile », puis « moyen », puis « non renseignée »
Et les écrans 1 et 2 affichent la mention « difficulté déduite de la cotation officielle la plus élevée des sentiers empruntés »
Et l'écran 2 signale que la cotation de « S3 » manque pour calculer la difficulté
Et l'écran 1 ne signale aucune cotation manquante
```

## Données

| Élément | Valeur |
|---|---:|
| Réponses du serveur | simulées, avec les cotations, la difficulté et les informations manquantes |
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Type de sortie | aller simple |
| Autres résultats des trajets | identiques dans les trois réponses |
| Trajet conseillé | aucun |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Cotations affichées | 3 | 2 dans l'écran 1 et 1 dans l'écran 2 |
| Sentiers avec « cotation non renseignée » | 3 | 1 dans l'écran 2 et 2 dans l'écran 3 |
| Difficultés affichées | « difficile », « moyen », « non renseignée » | une par écran, reprise de la réponse |
| Écrans avec la mention attendue | 1 et 2 | la difficulté est déduite des sentiers cotés |
| Écran qui signale une difficulté partielle | 2 | `S1` est coté, mais pas `S3` |

## Ce que ce cas ne vérifie pas

- le calcul de la difficulté, couvert par `CASE-TRAIL-23` ;
- une cotation absente dans le calcul, couverte par `CASE-TRAIL-25` ;
- l'absence d'effet du profil, couverte par `CASE-TRAIL-24` ;
- la mention « difficulté déduite » quand aucun sentier n'est coté, que la spec ne définit pas ;
- l'état et la date de chaque sentier, couverts par `CASE-TRAIL-68` ;
- les couleurs et les icônes ; les informations doivent être compréhensibles sans elles ;
- l'échelle officielle et la formulation exacte du signalement de l'écran 2.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_70_cotations_et_difficulte_affichees`
**Fichier :** web/tests/tests-composants/trail/case-trail-70.test.tsx

## Revue du test automatisé

- [ ] Le test affiche chaque trajet séparément, à partir d'une réponse simulée du serveur.
- [ ] Le test cherche chaque cotation dans la partie de l'écran propre à son sentier.
- [ ] Le test distingue la difficulté du parcours des cotations de ses sentiers.
- [ ] Le test compare « cotation non renseignée » et la mention citée par la spec, sans tenir compte des majuscules ni de la ponctuation autour.
- [ ] Le test vérifie que l'écran 2 nomme `S3` et rattache le manque à la difficulté du parcours.
- [ ] Le test vérifie l'absence de ce signalement dans l'écran 1.
- [ ] Le texte permet de comprendre la difficulté sans les couleurs ni les icônes.
- [ ] Le test échoue si la mention est volontairement supprimée de l'écran 1 ou 2.
- [ ] Le test échoue si une cotation absente est volontairement masquée ou remplacée par la difficulté du parcours.
- [ ] Le test échoue si la difficulté partielle est volontairement présentée comme complète.
- [ ] Le nom du test contient `CASE_TRAIL_70`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
