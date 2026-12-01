# CASE-GPX-06 — État, verdict et vigilances relus au moment de la validation

**Spécification :** `SPEC-GPX-01`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Entre l'affichage et la validation, un sentier peut fermer, sa source peut devenir
indisponible, le verdict peut se dégrader ou une vigilance majeure peut tomber. La
validation relit donc l'état, le verdict et les vigilances (décision d'équipe du
30/11/2026). Un trajet conseillé qui emprunte désormais un sentier désactivé ou à
`état inconnu` est refusé et recalculé (`R-02`, `SPEC-TRAIL-07` `AC-9`). Un trajet
choisi n'est pas bloqué mais l'utilisateur est averti et doit confirmer
(`SPEC-TRAIL-07` `AC-8`). Si cette règle casse, l'utilisateur valide un tracé sur la foi
d'informations dépassées, ou l'application conseille un sentier fermé.

## Cas

```gherkin
Étant donné Julien connecté
Et une recherche affichée le 15/01/2027 à 06h00, sans vigilance
Et les sentiers du tracé à valider ouverts, avec un verdict favorable
Et chacun des changements ci-dessous, survenu à 06h10 avant la validation de 06h15
  | n° | tracé à valider  | changement                                                    |
  | 1  | trajet choisi    | S2 forcé fermé par l'administrateur                           |
  | 2  | trajet conseillé | S3 désactivé par sa règle de sécurité                         |
  | 3  | trajet choisi    | source d'état de S1 devenue indisponible (état inconnu)       |
  | 4  | trajet conseillé | source d'état de S3 devenue indisponible (état inconnu)       |
  | 5  | trajet choisi    | verdict devenu « à risque » (pluie prévue au-dessus du seuil) |
  | 6  | trajet choisi    | vigilance officielle majeure publiée sur le secteur           |
  | 7  | trajet choisi    | aucun changement                                              |
Quand Julien demande la validation sans confirmer
Alors les situations 1, 3, 5 et 6 renvoient « confirmation requise » avec le nouvel état, le nouveau verdict ou l'alerte prioritaire
Et les situations 2 et 4 sont refusées, avec un trajet conseillé recalculé qui n'emprunte pas S3
Et la situation 7 est validée directement
Quand Julien confirme les situations 1, 3, 5 et 6
Alors le trajet choisi est validé
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re` |
| Trajet choisi (situations 1, 3, 5, 6 et 7) | S1 puis S2, ouverts, aucun trajet conseillé affiché |
| Trajet conseillé (situations 2 et 4) | S1 puis S3, affiché parce que S2 est désactivé dans ces deux situations |
| Autre candidat au trajet conseillé | S6 puis S3' (n'emprunte pas S3) |
| Affichage | 15/01/2027 à 06h00 (La Réunion) |
| Changement | 15/01/2027 à 06h10 |
| Validation | 15/01/2027 à 06h15 |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Réponses « confirmation requise » | 4 sur 7 | situations 1, 3, 5 et 6 : trajet choisi averti |
| Refus avec recalcul | 2 sur 7 | situations 2 et 4 : trajet conseillé désactivé ou à état inconnu |
| Trajet conseillé recalculé empruntant S3 | 0 sur 2 | S3 est désactivé ou à état inconnu |
| Validations directes | 1 sur 7 | situation 7 : rien n'a changé |
| Tracés validés après refus du trajet conseillé | 0 sur 2 | la validation refusée ne laisse rien en session |
| Tracés validés après confirmation | 4 sur 4 | le trajet choisi reste sous la main de l'utilisateur |

## Ce que ce cas ne vérifie pas

- les situations déjà connues à l'affichage, couvertes par `CASE-GPX-03` ;
- la relecture au téléchargement, couverte par `CASE-GPX-14` ;
- le choix du nouveau trajet conseillé, couvert par le domaine `TRAIL` (`SPEC-TRAIL-07`) ;
- le calcul de l'état inconnu et du verdict, couverts par les domaines `TRAIL` et `CALC`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_GPX_06_relecture_etat_verdict_vigilance_a_la_validation`
**Fichier :** server/tests/tests-integration/gpx/case-gpx-06.test.ts

## Revue du test automatisé

- [ ] Le test affiche la recherche, change l'état par les sources simulées, le forçage ou l'horloge, puis valide, sans nouvelle recherche entre les deux.
- [ ] Le test rend la source d'état de S1 ou S3 indisponible par la commande « être en panne » de la source simulée (`ADR-011`, point 9).
- [ ] Le test vérifie que le trajet conseillé recalculé est renvoyé avec le refus et qu'il n'emprunte pas S3.
- [ ] Le test garde la situation 7 comme témoin.
- [ ] Le test échoue si la validation volontairement se fie à l'état affiché au lieu de le relire.
- [ ] Le test échoue si un trajet conseillé à état inconnu est volontairement traité comme un trajet choisi (averti au lieu d'être refusé).
- [ ] Le nom du test contient `CASE_GPX_06`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
