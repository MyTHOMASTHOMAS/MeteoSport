# CASE-METEO-28 — Les autres données restent disponibles

**Spécification :** `SPEC-METEO-06`
**Critère d'acceptation :** `AC-4` ; cas limite 2
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Une zone ou une source indisponible n'empêche pas d'utiliser les autres (`REQ-103`,
`R-07`). Les données encore disponibles gardent leur valeur et leur date. Si cette
règle casse, un problème limité à une zone peut faire disparaître toutes les
informations utiles à la sécurité.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 09h30, heure de La Réunion
Et un itinéraire avec un départ à 10h00, qui traverse les zones « Z1 » puis « Z2 » par le sentier « S1 »
Et le spot « P1 » dans « Z1 » et le spot « P2 » dans « Z2 »
Et un utilisateur connecté
Et ces situations, testées séparément :
  | n° | changement                                                                        |
  | 1  | les prévisions de « Z1 » sont périmées, car la collecte de cette zone est arrêtée |
  | 2  | la source des données marines est en panne et n'a jamais envoyé de donnée         |
  | 3  | la source des prévisions est en panne et n'a jamais envoyé de donnée              |
  | 4  | la source des vigilances est en panne et n'a jamais envoyé de donnée              |
  | 5  | seules les données marines de « P1 » n'ont jamais été reçues, après des erreurs   |

Quand il consulte l'itinéraire, les prévisions de « Z1 » et de « Z2 », « P1 » et « P2 »
Alors les données disponibles sont :
  | n° | prévisions de Z1 | prévisions de Z2 | données marines de P1 | données marines de P2 | vigilances | état de S1 |
  | 1  | non              | oui              | oui                   | oui                   | oui        | oui        |
  | 2  | oui              | oui              | non                   | non                   | oui        | oui        |
  | 3  | non              | non              | oui                   | oui                   | oui        | oui        |
  | 4  | oui              | oui              | oui                   | oui                   | non        | oui        |
  | 5  | oui              | oui              | non                   | oui                   | oui        | oui        |
Et chaque donnée disponible garde sa propre valeur et sa date, dans toutes les réponses qui l'utilisent
Et chaque donnée indisponible est signalée sans valeur
Et aucun message d'indisponibilité ne concerne une donnée disponible
Et les consultations réussissent toutes

# Collecte
Et dans chaque situation, un échec n'empêche pas la collecte des autres zones, spots et sources
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 09h30 (La Réunion, UTC+4) |
| Données disponibles | reçues à 09h05, mises à jour à 09h00, avec des valeurs différentes pour chaque élément |
| Prévisions de `Z1` dans la situation 1 | dernière mise à jour à 03h00, sans aucun échec |
| Vigilances disponibles | absence de vigilance majeure confirmée pour `Z1` et `Z2` |
| État de `S1` | « ouvert », fourni par une source simulée, à jour |
| Âge maximal de chaque type | 6 h (paramètre de test) |
| Ordre des collectes | la zone, le spot ou la source en échec est essayé en premier |
| Base de données | une nouvelle base pour chaque situation |
| Plafonds d'appels | jamais atteints ; aucun refus pour quota |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Âge des prévisions de `Z1` dans la situation 1 | 6 h 30 : périmées | 09h30 − 03h00 > 6 h |
| Âge des données mises à jour à 09h00 | 30 min : à jour | 09h30 − 09h00 ≤ 6 h |
| Groupes de données disponibles | 5, 4, 4, 5 et 5 sur 6 | nombre de « oui » par situation |
| Tronçons avec une météo dans la situation 1 | seulement ceux de `Z2` | `Z1` est périmée |
| Réponses en erreur | 0 | dans les cinq situations |
| Essais de collecte sans lien avec l'échec | tous présents et réussis | ils ont lieu après l'échec simulé |

## Ce que ce cas ne vérifie pas

- l'âge exact auquel une donnée devient périmée, couvert par `CASE-METEO-26` ;
- toutes les pannes du registre et les données encore à jour pendant une panne, couvertes par `CASE-METEO-27` et, pour les vigilances, par `CASE-METEO-46` ;
- un refus pour quota, qui concerne toutes les zones et tous les spots des sources qui partagent ce quota, couvert par `CASE-METEO-35` ;
- le nom de chaque élément dans les messages, couvert par `CASE-METEO-30` ;
- les effets sur le verdict, couverts par `CASE-CALC-27`, et sur le classement des spots, couverts par `CASE-PECHE-02` ;
- l'affichage des données disponibles et indisponibles, couvert par `CASE-METEO-43`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_28_autres_donnees_toujours_disponibles`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-28.test.ts

## Revue du test automatisé

- [ ] Chaque situation commence avec une nouvelle base et ne contient qu'un seul problème.
- [ ] Les données passent par la collecte normale ; leur statut n'est pas modifié directement.
- [ ] Dans la situation 1, la collecte de « Z1 » s'arrête sans erreur ; les autres continuent.
- [ ] L'ordre des collectes place l'échec avant les autres essais.
- [ ] Le test vérifie les valeurs et les dates des données disponibles, et pas seulement l'absence d'erreur.
- [ ] Chaque message et chaque absence de valeur concerne seulement la donnée touchée.
- [ ] Pour l'itinéraire, le test vérifie la météo de chaque tronçon.
- [ ] Le test échoue si une seule zone périmée supprime volontairement la météo de tout l'itinéraire.
- [ ] Le test échoue si la panne d'une source rend volontairement une consultation impossible.
- [ ] Le test échoue si un échec de collecte arrête volontairement les essais suivants.
- [ ] Le test échoue si la panne des données marines de « P1 » touche volontairement « P2 ».
- [ ] Le test échoue si une donnée d'une autre zone ou d'un autre spot remplace volontairement la donnée indisponible.
- [ ] Le nom du test contient `CASE_METEO_28`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
