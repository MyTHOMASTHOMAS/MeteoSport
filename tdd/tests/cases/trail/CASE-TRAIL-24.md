# CASE-TRAIL-24 — Même difficulté pour tous les profils

**Spécification :** `SPEC-TRAIL-06`
**Critère d'acceptation :** `AC-2` ; cas limite 3
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

La difficulté vient de la cotation officielle des sentiers, jamais du profil
(`REQ-006`, `R-20`). Le profil change seulement le temps de parcours. Si cette règle
casse, un même sentier peut sembler plus facile pour un sportif rapide, alors que
son terrain n'a pas changé.

## Cas

```gherkin
Étant donné un parcours de « A » à « C », par « S1 » coté « moyen », puis « S2 » coté « difficile »
Et ces utilisateurs connectés :
  | utilisateur | profil                                   |
  | Julien      | 25 ans, 60 kg, 170 cm, VMA de 20 km/h     |
  | Sarah       | 60 ans, 90 kg, 180 cm, VMA de 10 km/h     |
  | Nadia       | aucune donnée renseignée                  |

Quand chaque utilisateur recherche ce parcours avec les mêmes critères
Alors chacun reçoit les cotations « moyen » pour « S1 » et « difficile » pour « S2 »
Et chacun reçoit la difficulté « difficile » et la même mention indiquant qu'elle est déduite
Et les temps de parcours sont de 2 h pour Julien, 4 h pour Sarah et 3 h 20 pour Nadia
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| `S1` et `S2` | 10 km chacun, plats, ouverts, reliés en `B` |
| Critères | de `A` à `C`, 08h00 (heure modifiée), aller simple, dénivelé accepté de 500 m, sans difficulté maximale |
| Échelle de cotation de test | « facile » < « moyen » < « difficile » |
| Consentement | accordé par les trois utilisateurs |
| VMA par défaut | 12 km/h (paramètre de test) |
| Vitesse de test | 50 % de la VMA pour tous les niveaux |
| Paliers de test | un niveau différent pour chacune des trois VMA utilisées |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Longueur du parcours | 20 km | 10 + 10 |
| Temps de Julien | 2 h | 20 ÷ (20 × 50 %) |
| Temps de Sarah | 4 h | 20 ÷ (10 × 50 %) |
| Temps de Nadia | 3 h 20 | 20 ÷ (12 × 50 %) |
| Difficulté pour les trois profils | « difficile » | plus haute cotation entre « moyen » et « difficile » |
| Différences de cotation, de difficulté ou de mention entre les profils | 0 | le profil n'a d'effet que sur le temps |

## Ce que ce cas ne vérifie pas

- le calcul de la difficulté du parcours, couvert par `CASE-TRAIL-23` ;
- une cotation absente, couverte par `CASE-TRAIL-25` ;
- le calcul des temps et l'avertissement sur la VMA par défaut, couverts par `CASE-CALC-01` et `CASE-CALC-03` ;
- le calcul du niveau d'après la VMA, couvert par `CASE-CALC-06` et `CASE-CALC-07` ;
- l'effet du niveau sur une suggestion de trace, couvert par `CASE-TRAIL-15` ;
- l'affichage de la difficulté, couvert par `CASE-TRAIL-70`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_24_difficulte_identique_pour_tous_les_profils`
**Fichier :** server/tests/tests-integration/trail/case-trail-24.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et trois comptes différents, chacun avec sa propre session.
- [ ] Les trois utilisateurs envoient exactement les mêmes critères, sans difficulté maximale.
- [ ] Les quatre données de Julien et Sarah sont différentes ; Nadia n'en a aucune.
- [ ] Le test vérifie que les trois trajets empruntent les mêmes sentiers.
- [ ] Le test compare toutes les cotations, la difficulté du parcours et la mention.
- [ ] Les trois temps différents, vérifiés avant arrondi, prouvent que les profils et les valeurs par défaut sont bien utilisés.
- [ ] Les trois VMA correspondent à trois niveaux différents, mais la difficulté est identique.
- [ ] Le test échoue si la difficulté dépend volontairement de la VMA ou du niveau.
- [ ] Le test échoue si l'âge, le poids ou la taille change volontairement la difficulté.
- [ ] Le test échoue si un profil vide donne volontairement une autre difficulté ou une difficulté absente.
- [ ] Le nom du test contient `CASE_TRAIL_24`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
