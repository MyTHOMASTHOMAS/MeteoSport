# CASE-TRAIL-22 — Aucune désactivation par une règle hors panel pilote

**Spécification :** `SPEC-TRAIL-05`
**Critère d'acceptation :** `AC-5` ; cas limite 5
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Les règles de sécurité propres aux sentiers n'existent que dans le panel pilote
(`REQ-023`, `R-06`, `R-19`). Hors panel, seule une fermeture peut désactiver un
sentier. Si cette règle casse, une règle qui n'a pas été validée pour un sentier
peut le désactiver et faire croire à une analyse propre à ce sentier.

## Cas

```gherkin
Étant donné ces sentiers, avec les mêmes conditions météo dangereuses :
  | sentier | panel pilote | état reçu | règles présentes dans les données               |
  | P1      | oui          | ouvert    | pluie forte                                     |
  | H1      | non          | ouvert    | pluie forte                                     |
  | H2      | non          | fermé     | pluie forte                                     |
  | H3      | non          | ouvert    | aucune                                          |
  | H4      | non          | ouvert    | température, dont la prévision est indisponible |

Quand l'application détermine l'état de chaque sentier
Alors les résultats sont :
  | sentier | état                                | désactivé | règles prises en compte |
  | P1      | désactivé par une règle de sécurité | oui       | pluie forte             |
  | H1      | ouvert                              | non       | aucune                  |
  | H2      | fermé                               | oui       | aucune                  |
  | H3      | ouvert                              | non       | aucune                  |
  | H4      | ouvert                              | non       | aucune                  |
Et l'alerte de « H2 » signale seulement la fermeture
Et « H4 » n'indique aucune règle non évaluable
```

## Données

| Élément | Valeur |
|---|---:|
| Instant du calcul | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| Passage sur chaque sentier | de 09h10 à 09h50, dans la même zone météo |
| États reçus | le 15/01/2027 à 06h00, à jour ; aucun forçage |
| Règle « pluie forte » | déclenchée si la pluie prévue dépasse 10 mm/h |
| Pluie prévue à 09h00 | 30 mm/h, donnée à jour |
| Règle « température » de `H4` | déclenchée si la température prévue dépasse 35 °C |
| Température prévue à 09h00 | indisponible |
| Vent prévu à 09h00 | rafales de 90 km/h, « à risque » dans la grille générale de test |
| Règles présentes hors panel | données volontairement incorrectes : l'import doit normalement les refuser |
| Règles de test | marquées comme validées |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Règle de `P1` | déclenchée | 30 > 10 mm/h et `P1` est dans le panel |
| Règles de `H1`, `H2` et `H4` | ignorées | ces sentiers sont hors panel |
| `H2` | fermé et désactivé | la fermeture s'applique dans et hors du panel |
| `H3` | ouvert | la grille générale agit sur le verdict, pas sur l'état du sentier |
| Sentiers désactivés | 2 sur 5 | `P1` par une règle, `H2` par sa fermeture |
| Sentiers hors panel désactivés par une règle | 0 sur 4 | `H1` à `H4` |

## Ce que ce cas ne vérifie pas

- le refus à l'import de règles hors panel, couvert par `CASE-REF-23` ;
- l'absence de règles hors panel dans le référentiel, couverte par `CASE-REF-27` ;
- le verdict hors panel et sa mention « indicatif, sentier non calibré », couverts par `CASE-CALC-24` ;
- les autres règles déclenchées dans le panel, couvertes par `CASE-TRAIL-20` ;
- un forçage hors panel, couvert par `CASE-TRAIL-19` ;
- le message sur l'absence de trajet conseillé, couvert par `CASE-TRAIL-29`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_22_aucune_regle_hors_panel`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-22.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] `P1` et `H1` ont les mêmes données ; seule leur appartenance au panel est différente.
- [ ] `P1` prouve que la règle fonctionne et que les conditions la déclenchent.
- [ ] Les données de `H1`, `H2` et `H4` contiennent bien une règle que le moteur doit ignorer.
- [ ] Le test vérifie l'état, le statut désactivé ou non, les alertes et les règles non évaluables.
- [ ] `H2` prouve que la fermeture hors panel est toujours prise en compte.
- [ ] Le test échoue si la condition d'appartenance au panel est volontairement supprimée.
- [ ] Le test échoue si une fermeture hors panel est volontairement ignorée.
- [ ] Le test échoue si la grille générale désactive volontairement un sentier.
- [ ] Le test échoue si une règle hors panel est volontairement indiquée comme non évaluable.
- [ ] Le nom du test contient `CASE_TRAIL_22`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
