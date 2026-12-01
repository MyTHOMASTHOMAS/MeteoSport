# CASE-TRAIL-73 — Message affiché quand il n'y a pas de trajet conseillé

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-4` à `AC-6` (interface) ; cas limite 1
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Sans trajet conseillé, l'écran distingue trois situations : trajet conseillé non
disponible hors panel, aucun candidat, ou aucun sentier désactivé (`REQ-008`). Si
cette règle casse, l'utilisateur peut croire qu'aucun problème n'existe, ou qu'une
alternative a été cherchée sans raison. Pour un trajet qui mêle sentiers du panel
et hors panel, la distinction est une décision de l'équipe. Les libellés sont
indicatifs.

## Cas

```gherkin
Étant donné un utilisateur connecté
Et ces réponses du serveur, affichées l'une après l'autre sur le même écran :
  | n° | trajet choisi                  | information sur le trajet conseillé |
  | 1  | « S1 », fermé, hors panel       | non disponible pour ce parcours     |
  | 2  | « S2 », fermé, dans le panel    | aucun candidat valide               |
  | 3  | « S3 », ouvert                  | aucune, car rien n'est désactivé    |
  | 4  | « S2 », fermé, dans le panel    | Roche Écrite                        |
  | 5  | « S2 », fermé, dans le panel    | aucun candidat valide               |

Quand chaque réponse est affichée
Alors les messages et le trajet conseillé affichés sont :
  | n° | message                                              | trajet conseillé |
  | 1  | trajet conseillé non disponible pour ce parcours     | aucun            |
  | 2  | aucun trajet conseillé disponible                    | aucun            |
  | 3  | aucun                                                | aucun            |
  | 4  | aucun                                                | Roche Écrite     |
  | 5  | aucun trajet conseillé disponible                    | aucun            |
Et le trajet choisi est toujours affiché
Et l'alerte de fermeture est affichée pour les trajets des réponses 1, 2, 4 et 5
Et le tracé de « Roche Écrite » n'est affiché que pour la réponse 4
```

## Données

| Élément | Valeur |
|---|---:|
| Réponses du serveur | simulées ; une nouvelle recherche affiche chaque réponse |
| `S1`, `S2` et `S3` | trois trajets choisis différents, avec leur propre tracé |
| « Roche Écrite » | parcours par `S4`, avec son propre tracé |
| Autres alertes et vigilance | aucune |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Messages affichés | 1, 1, 0, 0 et 1 | au plus un par réponse |
| Types de message différents | 2 | non disponible pour ce parcours ; aucun candidat |
| Trajets choisis affichés | 5 sur 5 | un par réponse |
| Alertes de fermeture | 1, 1, 0, 1 et 1 | `S3` est ouvert |
| Tracés conseillés affichés | 0, 0, 0, 1 et 0 | « Roche Écrite » seulement pour la réponse 4 |

## Ce que ce cas ne vérifie pas

- le choix du message par l'application, couvert par `CASE-TRAIL-29` à `CASE-TRAIL-31` ;
- le déclenchement d'un trajet conseillé, couvert par `CASE-TRAIL-26` ;
- un état inconnu sur le trajet choisi, couvert par `CASE-TRAIL-36` ;
- les verdicts affichés, couverts par `CASE-TRAIL-60` ;
- l'état détaillé et la date de chaque sentier, couverts par `CASE-TRAIL-68` ;
- la formulation exacte des messages, les couleurs et les icônes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_73_messages_sans_trajet_conseille`
**Fichier :** web/tests/tests-composants/trail/case-trail-73.test.tsx

## Revue du test automatisé

- [ ] Le test affiche les cinq réponses dans l'ordre, sans recharger entièrement l'application.
- [ ] Si l'écran demande le trajet conseillé par un second appel, le test simule aussi cette réponse.
- [ ] Le test distingue les deux types de message, sans comparer toute leur formulation.
- [ ] Pour les réponses 3 et 4, le test vérifie l'absence des deux messages.
- [ ] Après la réponse 4, la réponse 5 prouve que « Roche Écrite » et son tracé ont bien disparu.
- [ ] Le test vérifie le trajet choisi et les données de tracé reçues par la carte pour chaque réponse.
- [ ] Le test vérifie que l'alerte de fermeture est rattachée au bon sentier.
- [ ] Le test échoue si les deux messages sont volontairement remplacés par le même.
- [ ] Le test échoue si un message est volontairement affiché pour la réponse 3 ou 4.
- [ ] Le test échoue si un ancien message, trajet conseillé ou tracé reste volontairement affiché.
- [ ] Le test échoue si le trajet choisi ou son alerte est volontairement masqué faute de trajet conseillé.
- [ ] Le nom du test contient `CASE_TRAIL_73`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
