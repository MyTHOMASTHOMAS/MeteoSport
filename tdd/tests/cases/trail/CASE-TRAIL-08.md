# CASE-TRAIL-08 — Sentier fermé ou désactivé conservé avec une alerte

**Spécification :** `SPEC-TRAIL-02`
**Critère d'acceptation :** `AC-3` ; cas limite 6
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un sentier fermé ou désactivé reste dans le trajet choisi, avec une alerte
(`REQ-004`, `R-02`). L'équipe suppose que l'état des sentiers n'a pas d'effet sur
la construction, même si un autre itinéraire ouvert existe. Si cette règle casse,
le trajet demandé est modifié sans prévenir, ou l'utilisateur peut partir sur un
sentier dangereux sans être averti.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 07h00, heure de La Réunion
Et deux itinéraires de « A » à « C » : « S1 » puis « S2 », ou « S3 »
Et « S1 » et « S3 » ouverts, sans alerte
Et un utilisateur connecté
Et ces situations de « S2 », préparées séparément :
  | n° | état reçu pour S2 | pluie prévue sur S2 à l'heure de passage |
  | 1  | ouvert            | 2 mm/h                                   |
  | 2  | fermé             | 2 mm/h                                   |
  | 3  | ouvert            | 12 mm/h                                  |

Quand l'utilisateur recherche un trajet de « A » à « C » dans chaque situation, avec un départ à 08h00
Alors le trajet choisi emprunte toujours « S1 », puis « S2 »
Et « S1 » ne porte aucune alerte
Et « S2 » est présenté ainsi :
  | n° | état de S2                              | alerte                                          |
  | 1  | ouvert                                  | aucune                                          |
  | 2  | fermé                                   | sentier fermé                                   |
  | 3  | désactivé par une règle de sécurité     | règle « pluie forte », passage à partir de 09h00 |
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| `S1` | de `A` à `B`, 5 km, sans règle de sécurité |
| `S2` | de `B` à `C`, 5 km, dans le panel pilote, avec la règle « pluie forte » |
| `S3` | de `A` à `C`, 12 km, sans règle de sécurité |
| Règle « pluie forte » | déclenchée si la pluie prévue dépasse 10 mm/h ; règle de test marquée comme validée |
| Zones météo | zone 1 pour `S1` et `S3`, zone 2 pour `S2` |
| Pluie prévue | 2 mm/h dans la zone 1 ; 2 ou 12 mm/h dans la zone 2, de 09h00 à 10h59 |
| Vitesse de test | 5 km/h (VMA par défaut de 10 km/h × 50 %) |
| Dénivelés et cotations | 0 m et « facile » pour les trois sentiers |
| Critères | aller simple, 08h00 (heure modifiée), dénivelé accepté de 500 m, sans difficulté maximale |
| États et prévisions | reçus le 15/01/2027 à 06h00 et à jour |
| Forçages et alertes de l'administrateur | aucun |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Longueur par `S1` et `S2` | 10 km | 5 + 5, plus court que les 12 km de `S3` |
| Passage sur `S2` | de 09h00 à 10h00 | 08h00 + 5 km ÷ 5 km/h, puis 1 h sur `S2` |
| Règle dans les situations 1 et 2 | non déclenchée | 2 ≤ 10 mm/h |
| Règle dans la situation 3 | déclenchée | 12 > 10 mm/h |
| Trajets choisis différents selon l'état | 0 sur 3 | toujours `S1`, puis `S2` |
| Sentiers avec une alerte de fermeture ou de désactivation | 0, 1 et 1 | seulement `S2` dans les situations 2 et 3 |

## Ce que ce cas ne vérifie pas

- l'état, la date et l'alerte dans toutes les situations, couverts par `CASE-TRAIL-18` à `CASE-TRAIL-21` ;
- un forçage de l'administrateur, couvert par `CASE-TRAIL-19` et `CASE-TRAIL-35` ;
- le trajet conseillé ou les messages d'absence, couverts par `CASE-TRAIL-26` à `CASE-TRAIL-31` ;
- les alertes créées par l'administrateur, couvertes par `CASE-TRAIL-34` ;
- le verdict, couvert par `CASE-CALC-21` ;
- l'affichage des états et des alertes, couvert par `CASE-TRAIL-68` ;
- la formulation exacte des alertes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_08_sentier_desactive_conserve_avec_alerte`
**Fichier :** server/tests/tests-integration/trail/case-trail-08.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et rétablit la situation de départ avant chaque recherche.
- [ ] Le test enregistre l'état reçu et les prévisions ; il ne donne pas directement l'état calculé.
- [ ] Le test envoie les mêmes critères dans les trois situations.
- [ ] La situation 1 prouve que `S1` puis `S2` est le trajet normal et qu'aucune alerte n'est toujours présente.
- [ ] `S3` est bien ouvert et permet d'aller de `A` à `C` dans les trois situations.
- [ ] Le test vérifie le trajet choisi sans le confondre avec un éventuel trajet conseillé.
- [ ] Le test vérifie que l'alerte est rattachée à `S2` et distingue une fermeture d'une règle déclenchée.
- [ ] Dans la situation 3, le test vérifie la règle nommée et l'heure de passage.
- [ ] Le test échoue si un sentier fermé ou désactivé est volontairement retiré du trajet choisi.
- [ ] Le test échoue si la construction choisit volontairement `S3` parce qu'il est ouvert.
- [ ] Le test échoue si l'alerte de fermeture ou de désactivation est volontairement supprimée.
- [ ] Le nom du test contient `CASE_TRAIL_08`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
