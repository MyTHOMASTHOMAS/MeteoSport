# CASE-TRAIL-36 — Information manquante sur le trajet choisi : aucun trajet conseillé

**Spécification :** `SPEC-TRAIL-07`
**Critère d'acceptation :** `AC-8` ; cas limite 8
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un état inconnu, une règle non évaluable ou l'absence de donnée ne désactive pas un
sentier (`REQ-103`, `R-02`, `R-07`). Le trajet choisi reste sans trajet conseillé,
par décision de l'équipe, mais avec un message adapté. Si cette règle casse,
l'application peut présenter un danger non vérifié comme certain, ou ne pas inviter
à vérifier l'état. Les pannes suivent les décisions `P-16` et `P-17` ; pour un
sentier fermé, `P-17` est à valider par l'équipe et le client.

## Cas

```gherkin
Étant donné un trajet choisi par « P1 », un sentier du panel
Et « Roche Écrite », un parcours pilote disponible et conforme aux filtres
Et ces situations de « P1 », testées séparément :
  | n° | source et dernier état reçu              | règle de pluie                               |
  | 1  | en panne ; ouvert, il y a 49 h           | non déclenchée                               |
  | 2  | disponible ; ouvert, il y a 1 h          | non évaluable : prévision absente            |
  | 3  | disponible ; ouvert, il y a 1 h          | non évaluable : heure de passage inconnue    |
  | 4  | aucune source, aucun état                | non déclenchée                               |
  | 5  | en panne ; aucun état jamais reçu        | non déclenchée                               |
  | 6  | en panne ; ouvert, il y a 1 h            | non déclenchée                               |
  | 7  | en panne ; fermé, il y a 1 h             | non déclenchée                               |

Quand l'application détermine l'état de « P1 » et s'il faut un trajet conseillé
Alors les résultats sont :
  | n° | information sur P1                                  | invitation à vérifier l'état | trajet conseillé |
  | 1  | inconnu — source indisponible                       | oui                          | aucun            |
  | 2  | règle non évaluable                                 | oui                          | aucun            |
  | 3  | règle non évaluable                                 | oui                          | aucun            |
  | 4  | aucune information d'état — disponible par défaut   | non                          | aucun            |
  | 5  | inconnu — source indisponible                       | oui                          | aucun            |
  | 6  | inconnu — source indisponible                       | oui                          | aucun            |
  | 7  | fermé, avec un message sur la panne                 | non vérifiée par ce cas      | Roche Écrite     |
Et les situations 1 à 6 n'ont aucun message sur l'absence d'un trajet conseillé
Et la situation 4 n'a aucun message de source indisponible
```

## Données

| Élément | Valeur |
|---|---:|
| Instant du calcul | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| `P1` | sur le parcours « La Possession → Mafate », mais pas sur « Roche Écrite » |
| Passage sur `P1` | de 09h10 à 09h50, sauf dans la situation 3 |
| Règle de pluie de `P1` | déclenchée au-delà de 10 mm/h ; règle de test marquée comme validée |
| Pluie prévue sur `P1` | 2 mm/h à toutes les heures, sauf dans la situation 2 |
| Âge maximal d'un état | 24 h (paramètre de test) |
| « Roche Écrite » | tous ses sentiers sont ouverts, avec un verdict « favorable » |
| « Piton des Neiges » | fermé |
| Forçages, alertes et vigilance | aucun |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Situation 1 | état inconnu | 49 h > 24 h |
| Situations 2 et 3 | règle non évaluable | aucune prévision ou aucune heure ne peut être utilisée |
| Situations 4 et 5 | disponible par défaut, puis inconnu | aucun état reçu, mais seule la source de la situation 5 est en panne (`P-16`) |
| Situations 6 et 7 | inconnu, puis fermé | pendant une panne, seul un état « fermé » encore à jour est gardé (`P-17`) ; 1 h ≤ 24 h |
| Sentier désactivé | seulement dans la situation 7 | la fermeture est encore prise en compte |
| Trajets conseillés | 0 dans les situations 1 à 6, 1 dans la 7 | seul un sentier désactivé du panel en déclenche un |
| Invitations à vérifier l'état dans les situations 1 à 6 | 5 | toutes sauf la 4 |

## Ce que ce cas ne vérifie pas

- les mêmes informations manquantes sur un candidat, couvertes par `CASE-TRAIL-37` ;
- toutes les situations d'état et leurs dates, couvertes par `CASE-TRAIL-21` ;
- l'heure de passage inconnue, couverte en détail par `CASE-TRAIL-69` ;
- un trajet dont tous les états sont connus, couvert par `CASE-TRAIL-30` ;
- l'affichage des états et des messages, couvert par `CASE-TRAIL-68` ;
- l'effet des informations manquantes sur le verdict, couvert par `CASE-CALC-27`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_36_information_manquante_sans_trajet_conseille`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-36.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test fournit les données de chaque situation, et pas directement l'état ou la règle calculés.
- [ ] « Roche Écrite » peut être conseillé dans les sept situations.
- [ ] Le test vérifie l'information sur `P1`, son statut non désactivé, l'invitation attendue et l'absence de trajet conseillé dans les situations 1 à 6.
- [ ] Le test vérifie aussi l'absence des deux messages possibles sur le trajet conseillé.
- [ ] Les situations 4 et 5 ne diffèrent que par la présence d'une source en panne.
- [ ] Les situations 6 et 7 ne diffèrent que par l'état reçu.
- [ ] La situation 7 prouve que le moteur peut conseiller « Roche Écrite » malgré la panne.
- [ ] Le test échoue si un état inconnu ou une règle non évaluable désactive volontairement `P1`.
- [ ] Le test échoue si l'invitation à vérifier est volontairement supprimée ou ajoutée à la situation 4.
- [ ] Le test échoue si la fermeture de la situation 7 est volontairement ignorée à cause de la panne.
- [ ] Le nom du test contient `CASE_TRAIL_36`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
