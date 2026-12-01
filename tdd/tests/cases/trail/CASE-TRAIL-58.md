# CASE-TRAIL-58 — Vigilance majeure : trajet conseillé jamais favorable

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-13` ; cas limite 9
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Si une vigilance officielle majeure touche le secteur du trajet conseillé, celui-ci
reste affiché, par décision de l'équipe, mais avec une alerte prioritaire et jamais
avec un verdict « favorable » (`R-19`). Si cette règle casse, l'application peut
présenter comme favorable une sortie dans une zone en vigilance. Une vigilance dans
un autre secteur ne change pas son verdict.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 07h00, heure de La Réunion
Et un trajet choisi par « S2 », un sentier fermé du panel, dans le secteur ouest
Et « Roche Écrite », le seul candidat disponible, dans le secteur nord
Et un utilisateur connecté
Et ces vigilances officielles, testées séparément :
  | n° | secteur en vigilance majeure |
  | 1  | aucun                        |
  | 2  | nord                         |
  | 3  | est                          |
  | 4  | ouest                        |

Quand l'utilisateur recherche le trajet choisi
Alors « Roche Écrite » est conseillé dans les quatre situations
Et son verdict et son alerte prioritaire sont :
  | n° | verdict de « Roche Écrite » | alerte prioritaire |
  | 1  | favorable                   | non                |
  | 2  | pas « favorable »           | oui                |
  | 3  | favorable                   | non                |
  | 4  | favorable                   | non                |
Et dans la situation 4, l'alerte prioritaire concerne seulement le trajet choisi
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| `S2` | 5 km, sur le parcours « La Possession → Mafate », fermé par sa source |
| « Roche Écrite » | `S4`, 6 km, ouvert |
| « Piton des Neiges » | fermé dans les quatre situations |
| Dénivelés et cotations | 0 m et « facile » pour tous les sentiers |
| Secteurs de test | nord, est et ouest : trois zones météo sans partie commune, utilisées par la source de vigilance simulée |
| Vigilance dans les autres secteurs | source disponible et à jour, sans vigilance majeure |
| Prévisions | à jour et favorables dans les trois secteurs |
| Règles de sécurité et alertes de l'administrateur | aucune règle déclenchée ou non évaluable, aucune alerte |
| Critères | 08h00 (heure modifiée), aller simple, dénivelé accepté de 500 m, sans difficulté maximale |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Trajets conseillés | 1 dans chaque situation, « Roche Écrite » | `S2` est fermé ; « Roche Écrite » est le seul candidat disponible |
| Situation 1 | « favorable », sans alerte | météo favorable et aucune vigilance majeure |
| Situation 2 | pas « favorable », avec une alerte | la vigilance touche le secteur nord de « Roche Écrite » |
| Situation 3 | « favorable », sans alerte | le secteur est n'est pas traversé |
| Situation 4 | « favorable », sans alerte pour « Roche Écrite » | seul le secteur du trajet choisi est touché |
| Alertes prioritaires sur « Roche Écrite » | 0, 1, 0 et 0 | seulement dans la situation 2 |

## Ce que ce cas ne vérifie pas

- le calcul du verdict et de l'alerte prioritaire, couvert par `CASE-CALC-25` ;
- la valeur exacte du verdict sous vigilance ; ce cas exige seulement qu'il ne soit pas « favorable » ;
- une vigilance sans sentier désactivé, couverte par `CASE-TRAIL-30` ;
- le classement des candidats selon leur verdict, couvert par `CASE-TRAIL-59` ;
- des vigilances indisponibles ou périmées, couvertes pour le verdict par `CASE-CALC-27` ;
- les verdicts affichés sur les deux trajets, couverts par `CASE-TRAIL-60` ;
- les zones réelles, l'échelle officielle et la lecture de la source de vigilance.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_58_vigilance_sur_le_trajet_conseille`
**Fichier :** server/tests/tests-integration/trail/case-trail-58.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et une source de vigilance simulée.
- [ ] Le test rétablit les données avant chaque situation ; seul le secteur en vigilance change.
- [ ] Si le trajet conseillé demande un second appel, le test le fait avec les mêmes critères.
- [ ] Le test vérifie séparément le verdict et l'alerte de chaque trajet.
- [ ] La situation 1 prouve que « Roche Écrite » est favorable sans vigilance.
- [ ] Les situations 3 et 4 prouvent qu'un autre secteur, même celui du trajet choisi, n'a pas d'effet sur « Roche Écrite ».
- [ ] Dans la situation 4, le test vérifie que l'alerte prioritaire est bien rattachée au trajet choisi.
- [ ] Le test échoue si « Roche Écrite » est volontairement favorable dans la situation 2.
- [ ] Le test échoue si son alerte prioritaire est volontairement absente dans la situation 2, ou ajoutée dans une autre situation.
- [ ] Le test échoue si la vigilance supprime volontairement le trajet conseillé.
- [ ] Le nom du test contient `CASE_TRAIL_58`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
