# CASE-TRAIL-35 — Un forçage « ouvert » n'annule pas une règle de sécurité

**Spécification :** `SPEC-TRAIL-05`
**Critère d'acceptation :** `AC-7` ; cas limite 7
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Forcer un sentier à l'état ouvert remplace l'état reçu, mais pas les règles de
sécurité (`R-02`, `R-08`, décision de l'équipe). Si cette règle casse, un
administrateur peut rouvrir sans le vouloir un sentier dangereux à l'heure du
passage. L'utilisateur voit le forçage et sa date, mais jamais son auteur ni son
motif.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 07h00, heure de La Réunion
Et un trajet choisi par « S2 », un sentier du panel parcouru de 09h00 à 10h00
Et sa règle « radier submersible », déclenchée au-delà de 10 mm/h de pluie prévue
Et Julien connecté sans le rôle administrateur
Et ces situations, préparées séparément :
  | n° | état reçu | forçage de S2                         | pluie prévue de 09h00 à 10h59 |
  | 1  | fermé     | ouvert, le 14/01 à 18h00, sans limite | 12 mm/h                       |
  | 2  | fermé     | ouvert, le 14/01 à 18h00, sans limite | 2 mm/h                        |
  | 3  | ouvert    | aucun                                 | 12 mm/h                       |

Quand Julien recherche ce trajet
Alors « S2 » est présenté ainsi :
  | n° | état                                | désactivé | forçage mentionné dans l'alerte |
  | 1  | désactivé par une règle de sécurité | oui       | « ouvert », le 14/01 à 18h00    |
  | 2  | ouvert, le 14/01 à 18h00            | non       | pas d'alerte                    |
  | 3  | désactivé par une règle de sécurité | oui       | non                             |
Et l'alerte des situations 1 et 3 nomme « radier submersible » et le passage à partir de 09h00
Et la situation 1 ne signale pas « S2 » comme fermé
Et aucune réponse ne contient l'auteur ni le motif du forçage
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 07h00 (La Réunion, UTC+4) |
| `S2` | 5 km, plat, « facile », sur le parcours pilote « La Possession → Mafate » |
| Critères | 09h00 (heure modifiée), aller simple, dénivelé accepté de 500 m, sans difficulté maximale |
| Vitesse de test | 5 km/h (VMA par défaut de 10 km/h × 50 %) |
| État reçu | le 15/01/2027 à 06h00, à jour |
| Prévision de pluie | mise à jour le 15/01/2027 à 05h00, encore à jour |
| Âges maximaux | 24 h pour l'état, 6 h pour la prévision (paramètres de test) |
| Règle « radier submersible » | règle de test marquée comme validée |
| Auteur du forçage | Paul, `paul@exemple.re`, rôles utilisateur et administrateur |
| Motif du forçage | « MOTIF-INTERNE-4827 » |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Passage sur `S2` | de 09h00 à 10h00 | 5 km ÷ 5 km/h = 1 h |
| Règle à 12 mm/h | déclenchée | 12 > 10 |
| Règle à 2 mm/h | non déclenchée | 2 ≤ 10 |
| Situation 1 | désactivé | le forçage remplace « fermé », mais la règle s'applique ensuite |
| Situation 2 | ouvert, daté du forçage | le forçage remplace « fermé » et aucune règle n'est déclenchée |
| Situation 3 | désactivé, sans mention de forçage | règle déclenchée, sans forçage |
| Réponses contenant une information interne de Paul | 0 sur 3 | aucune information sur l'auteur ni le motif |

## Ce que ce cas ne vérifie pas

- la priorité, l'échéance et le retrait d'un forçage, couverts par `CASE-TRAIL-19` ;
- les autres façons de déclencher une règle, couvertes par `CASE-TRAIL-20` ;
- un forçage « ouvert » avec une règle non évaluable ;
- le trajet conseillé, couvert par `CASE-TRAIL-26` ;
- la mention du forçage dans l'explication, couverte par `CASE-CALC-29` ;
- l'enregistrement de l'auteur et du motif, couvert par `CASE-ADMIN-02` ;
- l'affichage et la formulation exacte de l'alerte.

---

## Test automatisé

**Nom attendu :**
`test_CASE_TRAIL_35_forcage_ouvert_et_regle_declenchee`
**Fichier :** server/tests/tests-integration/trail/case-trail-35.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée et rétablit les données avant chaque situation.
- [ ] Entre les situations 1 et 2, seule la pluie prévue change.
- [ ] Le test enregistre l'état reçu, le forçage et la prévision ; il ne fournit pas directement l'état calculé.
- [ ] Le test vérifie l'état, le statut désactivé ou non, la règle et l'heure de passage.
- [ ] La situation 2 prouve que le forçage « ouvert » est bien actif.
- [ ] La situation 3 prouve que le forçage n'est pas toujours mentionné.
- [ ] L'auteur et le motif sont bien enregistrés en base dans les situations 1 et 2.
- [ ] Dans les trois situations, le test cherche le motif, l'adresse et l'identifiant interne de Paul dans toute la réponse, explications comprises.
- [ ] Si les explications demandent un autre appel, le test vérifie aussi cette réponse.
- [ ] Le test échoue si le forçage « ouvert » annule volontairement la règle.
- [ ] Le test échoue si la mention ou la date du forçage est volontairement supprimée de l'alerte.
- [ ] Le test échoue si l'auteur ou le motif est volontairement ajouté à une réponse.
- [ ] Le nom du test contient `CASE_TRAIL_35`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
