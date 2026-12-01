# CASE-TRAIL-63 — Ajustement refusé ou dépassement affiché à l'écran

**Spécification :** `SPEC-TRAIL-02`
**Critère d'acceptation :** `AC-5` et `AC-6` (interface) ; cas limites 1, 2 et 5
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Après un ajustement refusé, l'utilisateur doit toujours voir son trajet et les
résultats correspondants (`REQ-003`). Si l'ajustement dépasse ses limites, il voit
le nouveau trajet avec un avertissement qui ne le bloque pas, par décision de
l'équipe. Si cette règle casse, l'écran peut montrer un trajet qui n'a jamais été
accepté, ou cacher le dépassement.

## Cas

```gherkin
Étant donné un utilisateur connecté, sur l'écran de son trajet choisi
Et le trajet affiché emprunte « S1 », puis « S2 », avec ses résultats

# Ajustements refusés
Quand il demande un ajustement et que le serveur le refuse car il est hors référentiel
Alors le message du serveur est affiché
Et le trajet et tous les résultats affichés n'ont pas changé
Quand il demande un autre ajustement et que le serveur le refuse car il est discontinu
Alors le nouveau message remplace le premier
Et le trajet et tous les résultats affichés n'ont toujours pas changé

# Ajustement accepté avec deux dépassements
Quand il remplace « S2 » par « S5 » et que le serveur accepte l'ajustement
Alors le trajet affiché emprunte « S1 », puis « S5 »
Et les résultats affichés sont ceux du nouveau trajet
Et un avertissement signale le dépassement du dénivelé accepté
Et un autre signale le dépassement de la difficulté maximale
Et aucun message de refus n'est encore affiché
Et aucune confirmation n'est demandée
Et l'utilisateur peut encore valider ou ajuster le trajet
```

## Données

| Élément | Valeur |
|---|---:|
| Critères de la recherche | aller simple, dénivelé accepté de 700 m, difficulté maximale « moyen » |
| Trajet de départ | `S1`, puis `S2` : 5 km, 500 m, « moyen », verdict « favorable », arrivée à 10h00 |
| Nouveau trajet | `S1`, puis `S5` : 6 km, 900 m, « difficile », verdict « défavorable », arrivée à 11h00 |
| Premier refus simulé | « Ce tracé ne fait pas partie des sentiers officiels. » |
| Second refus simulé | « Ce tracé ne relie plus le départ et l'arrivée. » |
| Réponse acceptée, simulée | nouveau trajet et ses résultats, avec les deux dépassements |
| Trajet conseillé | aucun, avant et après l'ajustement |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Demandes d'ajustement envoyées | 3 | 2 refusées + 1 acceptée |
| Trajet après les deux refus | `S1`, puis `S2`, avec ses résultats de départ | 0 ajustement accepté |
| Message de refus affiché | 1, puis 1, puis 0 | remplacé au second refus, retiré après l'ajustement accepté |
| Dépassement de dénivelé | signalé | 900 > 700, soit 200 m de plus |
| Dépassement de difficulté | signalé | « difficile » > « moyen » |
| Confirmations demandées après l'ajustement accepté | 0 | l'avertissement ne bloque pas |

## Ce que ce cas ne vérifie pas

- le refus du serveur, couvert par `CASE-TRAIL-10` ;
- la détection des dépassements, couverte par `CASE-TRAIL-56` ;
- le calcul des nouveaux résultats, couvert par `CASE-TRAIL-09` ;
- l'absence d'ajustement du trajet conseillé, couverte par `CASE-TRAIL-72` ;
- la confirmation demandée au moment de valider le tracé, couverte par `CASE-GPX-03` ;
- la façon de choisir un ajustement, que la spec laisse ouverte, et la formulation exacte des avertissements.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_63_reactions_de_l_ecran_a_un_ajustement`
**Fichier :** web/tests/tests-composants/trail/case-trail-63.test.tsx

## Revue du test automatisé

- [ ] Le test utilise l'action d'ajustement proposée à l'écran, sans changer directement l'état de la page.
- [ ] Si l'écran ne permet pas de choisir un ajustement invalide, le test simule un refus du serveur après un choix autorisé, par exemple si le référentiel a changé entre-temps.
- [ ] Après chaque refus, le test compare les sentiers, la distance, le dénivelé, la difficulté, le verdict et l'heure d'arrivée à ceux de départ.
- [ ] Le test vérifie le message reçu pour chacun des deux refus.
- [ ] Après l'ajustement accepté, le test vérifie que les six informations du nouveau trajet ont remplacé les anciennes.
- [ ] Le test distingue les deux avertissements et vérifie qu'ils restent affichés avec le nouveau trajet.
- [ ] Le test vérifie que les actions de validation et d'ajustement sont disponibles après l'avertissement.
- [ ] Le test échoue si le nouveau trajet est volontairement affiché avant la réponse et conservé malgré un refus.
- [ ] Le test échoue si l'un des avertissements est volontairement masqué.
- [ ] Le test échoue si une confirmation est volontairement exigée pour appliquer l'ajustement.
- [ ] Le nom du test contient `CASE_TRAIL_63`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
