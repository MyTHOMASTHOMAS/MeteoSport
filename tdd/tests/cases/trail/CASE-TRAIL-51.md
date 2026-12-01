# CASE-TRAIL-51 — Suggestion par niveau la plus proche du milieu

**Spécification :** `SPEC-TRAIL-04`
**Critère d'acceptation :** `AC-8` ; cas limite 5
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Si plusieurs traces conviennent au niveau choisi, l'application suggère celle dont
la durée totale est la plus proche du milieu de la plage (`REQ-010`, décision de
l'équipe). Si cette règle casse, la durée proposée peut être moins adaptée, ou
changer pour une même demande. À écart égal, l'ordre des identifiants départage les
traces (décision `P-9`).

## Cas

```gherkin
Étant donné le niveau « intermédiaire », avec une plage de 3 à 5 h pour toute la sortie
Et un utilisateur dont la VMA correspond au niveau « débutant »
Et ces réseaux, testés séparément, où chaque sentier plat part de « A » :
  | réseau | sentiers                                                         |
  | 1      | S1 (16 km, « facile »), S2 (19 km, « difficile »), S3 (23 km, « facile ») |
  | 2      | S4 (22,5 km, « facile »), S5 (17,5 km, « facile »)                  |
  | 3      | S6 (8 km, « facile »), S7 (10 km, « facile »), S8 (12 km, « facile ») |

Quand l'utilisateur demande une trace de niveau « intermédiaire » depuis « A » :
  | n° | réseau | type         | difficulté maximale |
  | 1  | 1      | aller simple | aucune              |
  | 2  | 1      | aller simple | moyen               |
  | 3  | 2      | aller simple | aucune              |
  | 4  | 3      | aller-retour | aucune              |
Alors une seule trace est suggérée pour chaque demande :
  | n° | trace | durée de toute la sortie |
  | 1  | S2    | 3 h 48                   |
  | 2  | S3    | 4 h 36                   |
  | 3  | S4    | 4 h 30                   |
  | 4  | S7    | 4 h                      |

# Ordre des données
Quand les quatre demandes sont refaites avec les sentiers fournis dans l'ordre inverse
Alors les quatre traces suggérées sont les mêmes
```

## Données

| Élément | Valeur |
|---|---:|
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Jonction déclarée | `A`, commune à tous les sentiers de chaque réseau |
| Dénivelé positif et négatif | 0 m pour tous les sentiers |
| VMA de l'utilisateur | 10 km/h, niveau « débutant » dans les paliers de test |
| Plage du niveau « débutant » | de 1 à 3 h (paramètre de test) |
| Plage du niveau « intermédiaire » | de 3 à 5 h (paramètre de test) |
| Vitesse de test | 5 km/h (10 km/h × 50 %) |
| Dénivelé accepté | non saisi |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Milieu de la plage | 4 h | (3 + 5) ÷ 2 |
| Durées du réseau 1 | 3 h 12, 3 h 48 et 4 h 36 | 16 ÷ 5, 19 ÷ 5 et 23 ÷ 5 |
| Écarts du réseau 1 | 48, 12 et 36 min | écart entre chaque durée et 4 h |
| Demandes 1 et 2 | `S2`, puis `S3` | 12 min est le plus petit écart ; sans `S2`, trop difficile : 36 < 48 |
| Durées du réseau 2 | 4 h 30 et 3 h 30 | 22,5 ÷ 5 et 17,5 ÷ 5 |
| Demande 3 | `S4` | écart de 30 min pour les deux, puis ordre des identifiants |
| Durées du réseau 3 en aller-retour | 3 h 12, 4 h et 4 h 48 | 16 ÷ 5, 20 ÷ 5 et 24 ÷ 5 |
| Demande 4 | `S7` | 4 h, exactement au milieu |
| Résultats différents avec les données inversées | 0 sur 4 | l'ordre reçu n'a aucun effet |

## Ce que ce cas ne vérifie pas

- la durée dans la plage, l'effet de la VMA et l'absence d'effet du niveau sur la cotation, couverts par `CASE-TRAIL-15` ;
- l'absence de trace dans la plage, couverte par `CASE-TRAIL-17` ;
- le choix entre plusieurs traces par distance, couvert par `CASE-TRAIL-42` ;
- l'effet du dénivelé sur la durée, couvert par `CASE-CALC-02` ;
- l'effet de l'état des sentiers sur une suggestion, couvert par `CASE-TRAIL-44`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_51_duree_la_plus_proche_du_milieu`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-51.test.ts

## Revue du test automatisé

- [ ] Le test appelle les moteurs avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test construit les trois réseaux séparément.
- [ ] Le test laisse le moteur calculer les durées avec les règles et les paramètres fournis.
- [ ] Le test vérifie la trace et sa durée avant arrondi : 3 h 48 ne doit pas devenir 3 h 50 pendant le calcul.
- [ ] Toutes les traces ont une durée dans la plage du niveau « intermédiaire » avant l'application du filtre.
- [ ] Dans le réseau 2, les écarts sont exactement égaux et `S5` est plus court que `S4`.
- [ ] Dans le réseau 3, seul le total de l'aller et du retour entre dans la plage.
- [ ] Le test refait les quatre demandes avec les sentiers dans l'ordre inverse.
- [ ] Le test échoue si le milieu de la plage du niveau « débutant », déduit de la VMA, est volontairement utilisé.
- [ ] Le test échoue si la trace la plus courte ou la plus longue est volontairement choisie.
- [ ] Le test échoue si le choix est volontairement fait avant d'appliquer la difficulté maximale.
- [ ] Le test échoue si une égalité est volontairement départagée par la durée ou l'ordre des données reçues.
- [ ] Le nom du test contient `CASE_TRAIL_51`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
