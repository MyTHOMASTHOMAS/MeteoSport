# CASE-TRAIL-72 — Ajustement possible pour le trajet choisi seulement

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** aucun AC dédié ; décision du 26/11/2026 sur l'ajustement
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le trajet conseillé ne peut pas être ajusté dans la première version, par décision
de l'équipe (`REQ-008`). Si cette règle casse, l'utilisateur peut modifier un
parcours qui a été choisi parce que tous ses sentiers sont disponibles. Le trajet
choisi, lui, peut toujours être ajusté.

## Cas

```gherkin
Étant donné un utilisateur connecté
Et un trajet choisi par « S2 », un sentier fermé du panel
Et « Roche Écrite » comme trajet conseillé

Quand l'utilisateur affiche le trajet choisi
Alors l'action d'ajustement est disponible
Quand il affiche le détail du trajet conseillé
Alors aucune action d'ajustement n'est disponible pour « Roche Écrite »
Et il peut toujours choisir de valider ce trajet
Quand il revient au trajet choisi
Alors l'action d'ajustement est de nouveau disponible
Et aucune demande d'ajustement n'a été envoyée
```

## Données

| Élément | Valeur |
|---|---:|
| Réponses du serveur | simulées, avec les deux trajets et leurs résultats |
| Trajet choisi | « La Possession → Mafate », par `S2`, verdict « à risque » |
| Trajet conseillé | « Roche Écrite », par `S4`, verdict « favorable » |
| Remplacements possibles de `S2` et `S4` | un autre sentier du référentiel pour chacun |
| Validation GPX | aucune avant le test |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Écrans avec l'action d'ajustement | 2 sur 3 | trajet choisi au début, puis au retour |
| Actions d'ajustement pour « Roche Écrite » | 0 | le trajet conseillé n'est pas ajustable |
| Actions de validation pour « Roche Écrite » | 1 | il peut être validé sans être ajusté |
| Demandes d'ajustement envoyées | 0 | aucun ajustement n'est effectué |

## Ce que ce cas ne vérifie pas

- l'ajustement du trajet choisi, couvert par `CASE-TRAIL-09` et `CASE-TRAIL-63` ;
- la validation d'un trajet, couverte par `CASE-GPX-01` ;
- les verdicts des deux trajets, couverts par `CASE-TRAIL-60` ;
- une demande d'ajustement du trajet conseillé envoyée directement au serveur, que la spec ne définit pas ;
- la mise en page et le nom exact des actions.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_72_ajustement_du_trajet_choisi_seulement`
**Fichier :** web/tests/tests-composants/trail/case-trail-72.test.tsx

## Revue du test automatisé

- [ ] Le test passe d'un trajet à l'autre comme le ferait l'utilisateur.
- [ ] Si l'écran demande le trajet conseillé par un second appel, le test simule aussi cette réponse.
- [ ] Un remplacement est possible pour `S4` : l'action n'est donc pas absente faute de choix.
- [ ] Sur le détail du trajet conseillé, le test cherche aussi l'action dans les menus et les boutons désactivés.
- [ ] Le test vérifie que l'action de validation concerne bien « Roche Écrite ».
- [ ] Les deux affichages du trajet choisi prouvent que l'action d'ajustement existe toujours pour ce trajet.
- [ ] Le test vérifie qu'aucune demande d'ajustement n'est envoyée.
- [ ] Le test échoue si l'action d'ajustement est volontairement ajoutée au trajet conseillé.
- [ ] Le test échoue si cette action est volontairement supprimée du trajet choisi, au début ou au retour.
- [ ] Le test échoue si la validation du trajet conseillé est volontairement supprimée avec l'ajustement.
- [ ] Le nom du test contient `CASE_TRAIL_72`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
