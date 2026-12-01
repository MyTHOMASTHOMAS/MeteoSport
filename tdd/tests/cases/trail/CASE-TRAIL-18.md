# CASE-TRAIL-18 — État, date et alerte de chaque sentier

**Spécification :** `SPEC-TRAIL-05`
**Critère d'acceptation :** `AC-1` ; cas limite 6
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Chaque sentier a un état et la date de cette information (`REQ-004`, `REQ-104`). Un
sentier fermé ou désactivé porte une alerte (`R-02`). Si cette règle casse,
l'utilisateur peut croire qu'une ancienne information est récente, ou ne pas savoir
qu'un sentier est dangereux. Pour une règle de sécurité, l'équipe suppose que la
date est celle des données utilisées.

## Cas

```gherkin
Étant donné un trajet en aller simple qui emprunte sept sentiers le 15/01/2027
Et ces informations pour chaque sentier :
  | sentier | état reçu, avec sa date | forçage                     | règles déclenchées           |
  | S1      | ouvert, 06h00           | aucun                       | aucune                       |
  | S2      | fermé, 05h30            | aucun                       | aucune                       |
  | S3      | ouvert, 06h00           | fermé, le 14/01 à 18h00     | aucune                       |
  | S4      | ouvert, 06h00           | aucun                       | pluie forte                  |
  | S5      | ouvert, 06h00           | aucun                       | pluies récentes              |
  | S6      | ouvert, 06h00           | aucun                       | pluie forte, pluies récentes |
  | S7      | fermé, 05h30            | aucun                       | pluie forte                  |

Quand l'application détermine l'état de chaque sentier
Alors les résultats sont :
  | sentier | état                                | date affichée   | alerte                           |
  | S1      | ouvert                              | 06h00           | aucune                           |
  | S2      | fermé                               | 05h30           | fermeture                        |
  | S3      | fermé                               | 14/01 à 18h00   | fermeture                        |
  | S4      | désactivé par une règle de sécurité | 05h00           | pluie forte                      |
  | S5      | désactivé par une règle de sécurité | 06h30           | pluies récentes                  |
  | S6      | désactivé par une règle de sécurité | 05h00 et 06h30  | pluie forte et pluies récentes   |
  | S7      | fermé                               | 05h30           | fermeture et pluie forte         |
```

## Données

| Élément | Valeur |
|---|---:|
| Instant du calcul | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| Dates sans jour dans le tableau | 15/01/2027 |
| Sentiers | tous dans le panel pilote, avec un seul passage de 09h10 à 09h50 |
| Forçage de `S3` | sans limite de durée, en cours |
| Règle « pluie forte » | `S4`, `S6` et `S7` : déclenchée si la pluie prévue dépasse 10 mm/h |
| Règle « pluies récentes » | `S5` et `S6` : déclenchée si le cumul des dernières 24 heures dépasse 50 mm |
| Autres règles | aucune ; toutes les règles de test sont marquées comme validées |
| Pluie prévue à 09h00 dans la zone des sentiers | 12 mm/h, prévision mise à jour le 15/01/2027 à 05h00 |
| Cumul de pluie des dernières 24 heures | 72 mm, donnée mise à jour le 15/01/2027 à 06h30 |
| Âges maximaux | 24 h pour les états, 6 h pour les données de pluie (paramètres de test) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Âge de l'état le plus ancien reçu d'une source | 1 h 30, à jour | 07h00 − 05h30 ≤ 24 h |
| Âge des données de pluie | 2 h et 30 min, à jour | 07h00 − 05h00 et 07h00 − 06h30 ≤ 6 h |
| Règle « pluie forte » | déclenchée | 12 > 10 mm/h |
| Règle « pluies récentes » | déclenchée | 72 > 50 mm |
| Date de `S4` et de `S5` | 05h00 et 06h30 | date des données de pluie, et non les 06h00 de l'état reçu |
| Date de `S7` | 05h30 | l'état affiché est la fermeture, même si une règle est aussi déclenchée |
| États « ouvert », « fermé » et « désactivé » | 1, 3 et 3 | `S1` ; `S2`, `S3`, `S7` ; `S4` à `S6` |
| Sentiers avec une alerte | 6 sur 7 | tous sauf `S1` |

## Ce que ce cas ne vérifie pas

- l'affichage des états, des dates et des alertes, couvert par `CASE-TRAIL-68` ;
- la fin d'un forçage, couverte par `CASE-TRAIL-19` ;
- le passage en cause et plusieurs règles sur un même sentier, couverts en détail par `CASE-TRAIL-20` ;
- les données indisponibles, périmées ou jamais reçues, couvertes par `CASE-TRAIL-21` ;
- un forçage « ouvert » avec une règle déclenchée, couvert par `CASE-TRAIL-35` ;
- plusieurs sources d'état contradictoires, couvertes par `CASE-REF-37` ;
- la formulation exacte des alertes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_18_etat_date_et_alerte_de_chaque_sentier`
**Fichier :** server/tests/tests-unitaires/trail/case-trail-18.test.ts

## Revue du test automatisé

- [ ] Le test appelle le moteur avec les données complètes, sans base, réseau ni horloge réelle.
- [ ] Le test fournit les règles, les valeurs et leurs dates ; il ne fournit pas l'état ni les règles déjà déclenchées.
- [ ] Le test compare l'état, toutes les dates et toutes les alertes des sept sentiers.
- [ ] Les quatre dates du 15/01/2027 sont différentes, pour repérer l'utilisation d'une mauvaise date.
- [ ] `S6` garde la date de chacune des deux données utilisées, avec la donnée correspondante.
- [ ] `S7` reste « fermé » et son alerte mentionne aussi la règle.
- [ ] `S1` prouve qu'une alerte n'est pas toujours ajoutée.
- [ ] Le test échoue si l'alerte de fermeture est volontairement supprimée.
- [ ] Le test échoue si la date de l'état reçu est volontairement affichée pour un sentier désactivé par une règle.
- [ ] Le test échoue si la date de l'état reçu ou l'instant du calcul remplace volontairement celle du forçage.
- [ ] Le test échoue si une règle déclenchée remplace volontairement l'état « fermé ».
- [ ] Le nom du test contient `CASE_TRAIL_18`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
