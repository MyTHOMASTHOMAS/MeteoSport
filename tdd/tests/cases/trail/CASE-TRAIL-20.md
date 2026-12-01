# CASE-TRAIL-20 — Règle déclenchée : sentier désactivé et règle nommée

**Spécification :** `SPEC-TRAIL-05`
**Critère d'acceptation :** `AC-3` ; cas limites 2, 6, 11 et 12
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Une seule règle de sécurité déclenchée, à l'aller ou au retour, suffit à désactiver
un sentier (`R-02`, `R-03`, `R-06`). L'alerte nomme cette règle. Une autre
information manquante ne doit pas annuler la désactivation. Si cette règle casse,
un sentier dangereux peut être proposé à l'utilisateur.

## Cas

```gherkin
Étant donné un sentier du panel pilote parcouru à l'aller de 09h10 à 09h50 et au retour de 13h10 à 13h50
Et sa règle « pluie forte », déclenchée au-delà de 10 mm/h à l'heure de passage
Et sa règle « pluies récentes », déclenchée au-delà de 50 mm au cours des dernières 24 heures
Et ces situations, testées séparément :
  | n° | état reçu   | pluie à 09h00 | pluie à 13h00 | cumul sur 24 h |
  | 1  | ouvert      | 12 mm/h       | 2 mm/h        | 24 mm          |
  | 2  | ouvert      | 2 mm/h        | 12 mm/h       | 24 mm          |
  | 3  | ouvert      | 12 mm/h       | 12 mm/h       | 24 mm          |
  | 4  | ouvert      | 10 mm/h       | 10 mm/h       | 50 mm          |
  | 5  | ouvert      | 2 mm/h        | 2 mm/h        | 72 mm          |
  | 6  | indisponible | 12 mm/h      | 2 mm/h        | 24 mm          |
  | 7  | ouvert      | 12 mm/h       | 2 mm/h        | indisponible   |
  | 8  | fermé       | 12 mm/h       | 2 mm/h        | 24 mm          |
  | 9  | ouvert      | 12 mm/h       | 2 mm/h        | 72 mm          |

Quand l'application détermine l'état du sentier
Alors les résultats sont :
  | n° | état      | règles déclenchées, avec le passage concerné  |
  | 1  | désactivé | pluie forte (aller)                           |
  | 2  | désactivé | pluie forte (retour)                          |
  | 3  | désactivé | pluie forte (aller et retour)                 |
  | 4  | ouvert    | aucune                                        |
  | 5  | désactivé | pluies récentes                               |
  | 6  | désactivé | pluie forte (aller)                           |
  | 7  | désactivé | pluie forte (aller)                           |
  | 8  | fermé     | pluie forte (aller)                           |
  | 9  | désactivé | pluie forte (aller) et pluies récentes        |
Et chaque alerte nomme toutes les règles déclenchées
Et les règles déclenchées à une heure de passage indiquent aussi cette heure
Et la situation 7 indique que la règle « pluies récentes » est non évaluable
Et le sentier est désactivé au sens de la règle R-02 dans toutes les situations sauf la 4
```

## Données

| Élément | Valeur |
|---|---:|
| Instant du calcul | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| Signification de « désactivé » dans le tableau des résultats | état « désactivé par une règle de sécurité » |
| Zone météo | la même à l'aller et au retour |
| Règles de test | toutes les deux marquées comme validées |
| État reçu, sauf dans la situation 6 | le 15/01/2027 à 06h00, à jour |
| Source d'état dans la situation 6 | en panne ; dernier état « ouvert » reçu le 13/01/2027 à 06h00, périmé |
| Cumul dans la situation 7 | une heure manque parmi les 24 dernières heures |
| Autres prévisions et cumuls | complets et à jour |
| Âge maximal d'un état | 24 h (paramètre de test) |
| Forçages | aucun |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Pluie forte à 12, 10 et 2 mm/h | déclenchée, puis non déclenchée deux fois | 12 > 10, 10 = 10 et 2 < 10 : seul un dépassement déclenche la règle |
| Pluies récentes à 72, 50 et 24 mm | déclenchée, puis non déclenchée deux fois | 72 > 50, 50 = 50 et 24 < 50 |
| Situation 6 | désactivé | la règle est déclenchée, même si l'état de la source est inconnu |
| Situation 7 | désactivé | une règle est déclenchée, même si l'autre n'est pas évaluable |
| Situation 8 | fermé, avec deux motifs dans l'alerte | la fermeture détermine l'état, mais la règle reste mentionnée |
| Situations avec un sentier désactivé au sens de `R-02` | 8 sur 9 | 1 à 3 et 5 à 9 |

## Ce que ce cas ne vérifie pas

- la date affichée pour chaque état, couverte par `CASE-TRAIL-18` ;
- le message sur une source en panne ou une règle non évaluable, couvert par `CASE-TRAIL-21` ;
- le choix de la zone et de l'heure de prévision, couvert par `CASE-TRAIL-45` ;
- un forçage « ouvert » avec une règle déclenchée, couvert par `CASE-TRAIL-35` ;
- une heure de passage non estimable, couverte par `CASE-TRAIL-69` ;
- le calcul du cumul de pluie, couvert par `CASE-METEO-20` et `CASE-METEO-21` ;
- les seuils réels, à valider à la recette.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_20_regle_declenchee_sentier_desactive`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-20.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test exécute les neuf situations avec les deux mêmes règles et les deux mêmes passages.
- [ ] Le test vérifie l'état, le statut désactivé ou non, toutes les règles de l'alerte et leurs passages.
- [ ] Les situations 1 à 3 distinguent l'aller, le retour et les deux passages.
- [ ] La situation 4 vérifie que les valeurs exactement égales aux seuils ne déclenchent rien.
- [ ] La situation 5 prouve qu'une règle peut utiliser une autre donnée qu'une prévision météo.
- [ ] Dans les situations 6 et 7, l'information manquante est absente des données ; elle n'est pas remplacée par 0.
- [ ] Dans la situation 8, l'état reste « fermé » et la règle est aussi mentionnée.
- [ ] Le test échoue si le retour est volontairement ignoré.
- [ ] Le test échoue si toutes les règles doivent volontairement être déclenchées pour désactiver le sentier.
- [ ] Le test échoue si une source indisponible ou une règle non évaluable annule volontairement la désactivation.
- [ ] Le test échoue si seule la première règle déclenchée est volontairement nommée.
- [ ] Le nom du test contient `CASE_TRAIL_20`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
