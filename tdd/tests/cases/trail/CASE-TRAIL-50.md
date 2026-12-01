# CASE-TRAIL-50 — Alertes jointes aux sentiers du parcours proche

**Spécification :** `SPEC-TRAIL-03`
**Critère d'acceptation :** `AC-7` ; cas limite 4
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un parcours proche affiché comme trajet choisi porte les mêmes alertes : fermeture
ou désactivation d'un sentier (`REQ-004`, `R-02`) et alertes en cours de
l'administrateur (`REQ-026`, `R-11`). Si cette règle casse, l'utilisateur peut
suivre ce parcours sans connaître un danger déjà signalé.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 07h00, heure de La Réunion
Et « S1 », le seul itinéraire de « A » à « B », avec 1 800 m de dénivelé positif
Et « S2 » de « A » à « M », puis « S3 » de « M » à « N », avec 900 m de dénivelé positif au total
Et « S3 » ouvert, avec une alerte en cours « travaux » et une ancienne alerte « éboulement »
Et une alerte en cours « chute de pierres » sur « S1 »
Et un utilisateur connecté
Et ces situations de « S2 », préparées séparément :
  | n° | état reçu pour S2 | pluie tombée au cours des dernières 24 heures |
  | 1  | ouvert            | 24 mm                                         |
  | 2  | fermé             | 24 mm                                         |
  | 3  | ouvert            | 72 mm                                         |

Quand l'utilisateur recherche un trajet de « A » à « B » avec un dénivelé accepté de 1 000 m
Et qu'il affiche le parcours proche proposé comme trajet choisi
Alors ce parcours emprunte « S2 », puis « S3 »
Et « S2 » est présenté ainsi :
  | n° | état de S2                          | alerte                          |
  | 1  | ouvert                              | aucune                          |
  | 2  | fermé                               | sentier fermé                   |
  | 3  | désactivé par une règle de sécurité | règle « pluies récentes »       |
Et « S3 » est toujours ouvert, avec la seule alerte « travaux »
Et l'alerte « chute de pierres » n'est pas affichée avec ce parcours
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| `S1` | 10 km, 1 800 m de dénivelé positif, ouvert |
| `S2` | 5 km, 400 m de dénivelé positif, dans le panel pilote |
| `S3` | 5 km, 500 m de dénivelé positif, hors panel pilote |
| Dénivelés négatifs et cotations | 0 m et « facile » pour les trois sentiers |
| Jonctions déclarées | `A` (`S1` et `S2`) et `M` (`S2` et `S3`) |
| Règle « pluies récentes » de `S2` | déclenchée si le cumul des dernières 24 heures dépasse 50 mm ; règle de test marquée comme validée |
| Pluie enregistrée pour les 24 dernières heures | 1 mm par heure dans les situations 1 et 2, 3 mm dans la situation 3, sans heure manquante |
| Alerte « travaux » de `S3` | jusqu'au 16/01/2027 à 18h00 |
| Alerte « éboulement » de `S3` | terminée le 14/01/2027 à 18h00 |
| Alerte « chute de pierres » de `S1` | jusqu'au 16/01/2027 à 18h00 |
| Critères | aller simple, 08h00 (heure modifiée), dénivelé accepté de 1 000 m, sans difficulté maximale |
| Données externes | à jour ; aucun forçage ni vigilance |
| Temps de parcours | donnés par une règle de test ; la règle « pluies récentes » n'en dépend pas |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Itinéraire jusqu'à `B` | bloqué | 1 800 > 1 000 |
| Dénivelé du parcours proche | 900 m, par `S2` et `S3` | 400 + 500 ≤ 1 000 ; `S2` seul n'a que 400 m |
| Cumul de pluie, situations 1 et 2 | 24 mm, règle non déclenchée | 24 × 1 ≤ 50 |
| Cumul de pluie, situation 3 | 72 mm, règle déclenchée | 24 × 3 > 50 |
| Alertes de fermeture ou de désactivation sur `S2` | 0, 1 et 1 | selon les situations 1, 2 et 3 |
| Alertes de l'administrateur sur le parcours | 1 dans chaque situation | « travaux » ; « éboulement » est terminée et « chute de pierres » concerne `S1` |

## Ce que ce cas ne vérifie pas

- le choix du parcours proche, couvert par `CASE-TRAIL-11` et `CASE-TRAIL-12` ;
- un trajet conseillé ajouté au parcours proche, couvert par `CASE-TRAIL-64` ;
- les mêmes alertes sur un trajet construit normalement, couvertes par `CASE-TRAIL-08` et `CASE-TRAIL-34` ;
- toutes les durées d'alerte, couvertes par `CASE-TRAIL-34` ;
- l'évaluation des règles, couverte par `CASE-TRAIL-20`, et le cumul de pluie, couvert par `CASE-METEO-20` ;
- la validation du parcours proche pour l'export, couverte par `CASE-GPX-05` ;
- l'affichage des alertes de l'administrateur, couvert par `CASE-TRAIL-75` ;
- la formulation exacte des alertes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_50_alertes_du_parcours_proche`
**Fichier :** server/tests/tests-integration/trail/case-trail-50.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et rétablit les données avant chaque situation.
- [ ] Le test enregistre l'état reçu, les 24 heures de pluie et les alertes ; il ne fournit pas directement l'état calculé.
- [ ] Le test vérifie que la recherche est bloquée, puis utilise le parcours proche qu'elle propose.
- [ ] Si l'affichage du parcours proche demande un second appel, le test le fait avec les mêmes critères.
- [ ] Le test vérifie chaque alerte et le sentier auquel elle est rattachée.
- [ ] La situation 1 prouve que les alertes de fermeture ou de désactivation ne sont pas toujours présentes.
- [ ] Les trois alertes de l'administrateur existent dans la base avant chaque recherche.
- [ ] Le test vérifie que « travaux » ne change pas l'état de `S3`.
- [ ] Le test échoue si les alertes sont volontairement calculées seulement pour un trajet construit normalement.
- [ ] Le test échoue si l'alerte de fermeture, celle de désactivation ou l'alerte « travaux » est volontairement supprimée.
- [ ] Le test échoue si une alerte terminée ou celle de `S1` est volontairement ajoutée au parcours proche.
- [ ] Le nom du test contient `CASE_TRAIL_50`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
