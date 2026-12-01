# CASE-TRAIL-43 — Candidat sous alerte accepté, mais moins bien classé

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-10` ; cas limite 10
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Une alerte de l'administrateur n'écarte pas un candidat, mais elle est jointe au
trajet conseillé (`REQ-026`, `R-02`, `R-11`). À verdict et conservation du départ
et de l'arrivée égaux, un candidat sans alerte est préféré, par décision de
l'équipe. Si cette règle casse, une bonne alternative peut être écartée, ou un
parcours avec un danger signalé peut être préféré sans raison.

## Cas

```gherkin
Étant donné un trajet choisi de « A » à « B », et l'instant d'affichage fixé à 10h00
Et « Mafate », « Roche Écrite » et « Piton des Neiges », les trois parcours pilotes
Et ces candidats disponibles et conformes aux filtres, avec leurs alertes en cours :
  | n° | candidats, avec leur verdict et leurs alertes                                                       |
  | 1  | Roche Écrite : favorable, aucune alerte ; Piton des Neiges : favorable, 1 alerte                    |
  | 2  | Roche Écrite : favorable, 1 alerte ; Piton des Neiges : favorable, 3 alertes                        |
  | 3  | Piton des Neiges seulement : favorable, 1 alerte                                                    |
  | 4  | Roche Écrite : défavorable, aucune alerte ; Piton des Neiges : favorable, 1 alerte                  |
  | 5  | Mafate, de A à B : favorable, 1 alerte ; Roche Écrite : favorable, aucune alerte                     |
Et un essai 6, où les deux candidats de l'essai 1 sont favorables, mais l'alerte de « Piton des Neiges » est terminée depuis 09h59

Quand l'application choisit le trajet conseillé
Alors les résultats sont :
  | n° | trajet conseillé  | alertes jointes au trajet conseillé |
  | 1  | Roche Écrite      | 0                                  |
  | 2  | Piton des Neiges  | 3                                  |
  | 3  | Piton des Neiges  | 1                                  |
  | 4  | Piton des Neiges  | 1                                  |
  | 5  | Mafate            | 1                                  |
  | 6  | Piton des Neiges  | 0                                  |
```

## Données

| Élément | Valeur |
|---|---:|
| « Roche Écrite » | départ à 30 km de `A` ; n'arrive pas en `B` |
| « Piton des Neiges » | départ à 5 km de `A` ; n'arrive pas en `B` |
| « Mafate » | part de `A` et arrive en `B` |
| Sentier désactivé du trajet choisi, essais 1 à 4 et 6 | sentier du parcours « Mafate », qui est donc écarté |
| Sentier désactivé du trajet choisi, essai 5 | sentier du parcours « Piton des Neiges », qui est donc écarté |
| « Roche Écrite » dans l'essai 3 | un sentier fermé |
| Distances | à vol d'oiseau, depuis `A` (décision `P-8`) |
| Alertes en cours | sans limite de durée ; toutes rattachées à un sentier du candidat |
| Date | 15/01/2027 (La Réunion, UTC+4) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Essai 1 | « Roche Écrite » | même verdict ; sans alerte, même si 30 km > 5 km |
| Essai 2 | « Piton des Neiges » | les deux ont au moins une alerte ; leur nombre ne compte pas, et 5 km < 30 km |
| Essai 3 | « Piton des Neiges » | seul candidat, accepté avec son alerte |
| Essai 4 | « Piton des Neiges » | « favorable » passe avant « défavorable », même avec une alerte |
| Essai 5 | « Mafate » | mêmes verdicts ; il garde le départ et l'arrivée, ce qui passe avant l'absence d'alerte |
| Essai 6 | « Piton des Neiges » | son alerte est terminée (09h59 < 10h00) ; 5 km < 30 km |

## Ce que ce cas ne vérifie pas

- le classement complet des candidats, couvert par `CASE-TRAIL-59` ;
- les alertes terminées, retirées ou sans limite, couvertes en détail par `CASE-TRAIL-34` ;
- les alertes réellement enregistrées et jointes par le serveur, couvertes par `CASE-TRAIL-34` ;
- l'absence de désactivation par une alerte, couverte par `CASE-TRAIL-34` ;
- l'affichage des alertes du trajet conseillé, couvert par `CASE-TRAIL-75`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_43_effet_d_une_alerte_sur_le_classement`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-43.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Chaque essai contient au plus deux candidats, car le sentier désactivé écarte son parcours.
- [ ] Le test fournit les alertes avec leurs dates, et pas un classement déjà calculé.
- [ ] Le test vérifie le trajet conseillé et la liste complète des alertes de ce trajet.
- [ ] Les essais 1 et 6 ne diffèrent que par la date de fin de l'alerte.
- [ ] Dans l'essai 2, les nombres d'alertes sont différents, pour vérifier qu'ils ne sont pas comparés.
- [ ] Les essais 4 et 5 prouvent que deux critères passent avant l'absence d'alerte.
- [ ] Le test échoue si une alerte écarte volontairement un candidat.
- [ ] Le test échoue si l'absence d'alerte est volontairement ignorée, ou placée avant le verdict ou la conservation du départ et de l'arrivée.
- [ ] Le test échoue si le nombre d'alertes ou une alerte terminée change volontairement le classement.
- [ ] Le test échoue si les alertes du trajet conseillé sont volontairement supprimées.
- [ ] Le nom du test contient `CASE_TRAIL_43`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
