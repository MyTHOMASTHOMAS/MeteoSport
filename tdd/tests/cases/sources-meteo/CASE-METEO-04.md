# CASE-METEO-04 — Suites de l'absence de source gratuite selon la donnée

**Spécification :** `SPEC-METEO-01`
**Critère d'acceptation :** `AC-4` ; cas limites 1 et 6
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Sans source gratuite, la suite dépend de la donnée. Un critère de pêche est retiré
et signalé (`REQ-024`). L'administrateur peut saisir l'état d'un sentier (`REQ-021`,
`R-08`). Les prévisions et les vigilances sont signalées comme indisponibles
(`REQ-103`, `R-07`). Si cette règle casse, l'application peut inventer une valeur,
cacher le retrait d'un critère ou laisser croire qu'il n'y a pas de vigilance.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 08h00, heure de La Réunion
Et la zone « Côte Ouest », le spot « Spot témoin » dans cette zone et le sentier « S1 »
Et un utilisateur connecté et un administrateur connecté
Et ces situations, testées séparément avec une base vide de données externes :
  | n° | donnée sans source gratuite | raison                                       |
  | 1  | houle                       | la seule source trouvée est payante          |
  | 2  | marée                       | la seule source gratuite ne couvre pas l'île |
  | 3  | état des sentiers           | aucune source automatique trouvée            |
  | 4  | prévisions                  | aucune source trouvée                        |
  | 5  | vigilances                  | aucune source trouvée                        |
Et toutes les autres sources disponibles et à jour
Et l'application démarrée avec les sources de la situation, puis une collecte terminée

# Critères de pêche
Quand l'utilisateur demande une recommandation de pêche dans les situations 1, 2 et 4
Alors les critères retirés et signalés « sans source gratuite » sont :
  | n° | critères retirés |
  | 1  | houle            |
  | 2  | marée            |
  | 4  | vent et pluie    |
Et chaque critère retiré n'a ni valeur ni date et n'entre pas dans le classement
Et les autres critères, parmi le vent, la houle, la marée, le solunaire et la pluie, sont utilisés

# État des sentiers
Quand l'utilisateur consulte l'état de « S1 » dans la situation 3
Alors l'état est « aucune information d'état — disponible par défaut », sans date
Quand l'administrateur saisit « fermé » pour « S1 » à 08h00, avec un motif et sans limite de durée
Et que l'utilisateur consulte de nouveau l'état de « S1 »
Alors l'état est « fermé », avec la date du 15/01/2027 à 08h00

# Prévisions et vigilances
Quand l'utilisateur consulte les prévisions de « Côte Ouest » dans la situation 4
Alors un message indique que les prévisions de « Côte Ouest » sont indisponibles
Et la réponse ne contient ni valeur de prévision ni date de mise à jour
Quand l'utilisateur consulte le « Spot témoin » dans la situation 5
Alors un message indique que les vigilances de « Côte Ouest » sont indisponibles pour le « Spot témoin »
Et la réponse ne contient ni niveau de vigilance ni date de mise à jour des vigilances
Et elle n'indique jamais qu'il n'y a pas de vigilance

# Sources refusées
Et dans les cinq situations, aucune source n'est appelée pour la donnée sans source gratuite
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 08h00 (La Réunion, UTC+4) |
| Sources disponibles | sources simulées, avec des données mises à jour à 07h00 |
| Âges maximaux | 6 h pour chaque type de donnée (paramètres de test) |
| Source de prévisions | fournit aussi le vent et la pluie pour la pêche (`ADR-005`) |
| Houle et marée | deux sources simulées séparées, pour en retirer une seule à la fois |
| Solunaire | calculé par l'application, sans source externe |
| Créneau de pêche | le 15/01/2027, de 09h00 à 11h00 |
| `S1` | sentier sans règle de sécurité ; aucun état reçu ni saisi avant le test |
| Sources refusées dans les situations 1 et 2 | simulées, mais non retenues ; leurs appels sont comptés |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Critères retirés dans les situations 1, 2 et 4 | 1, 1 et 2 | houle ; marée ; vent et pluie, car la source de prévisions les fournit |
| Autres critères utilisés dans ces situations | 4, 4 et 3 | sur 5 : vent, houle, marée, solunaire et pluie ; la clarté et la distance ne sont pas comptées |
| État de `S1` avant la saisie | disponible par défaut, sans date | aucune source et aucun état connu (`R-02`) |
| État de `S1` après la saisie | fermé, le 15/01 à 08h00 | la saisie de l'administrateur est appliquée (`R-08`) |
| Prévisions dans la situation 4 | 0 valeur et 0 date | aucune donnée reçue |
| Vigilances dans la situation 5 | 0 niveau et 0 date | l'absence de vigilance n'est pas confirmée |
| Appels pour une donnée sans source | 0 dans les 5 situations | aucune source n'est retenue pour elle |

## Ce que ce cas ne vérifie pas

- le refus d'une source payante dans le catalogue, couvert par `CASE-METEO-02`, ou d'une source qui ne couvre pas La Réunion, couvert par `CASE-METEO-01` ;
- le classement sans un critère, le cas où tous les critères sont sans source et la clarté de l'eau, couverts par `CASE-PECHE-02` ;
- les données marines sans source sur la page d'un spot, couvertes par `CASE-PECHE-03` ;
- les droits, la durée, le motif et le retrait d'une saisie, couverts par `CASE-ADMIN-02` ;
- une source retenue, mais en panne, couverte par `CASE-METEO-27` et, pour les vigilances, par `CASE-METEO-46` ;
- l'effet des vigilances indisponibles sur le verdict, couvert par `CASE-CALC-25` ;
- le nom de chaque élément dans les messages, couvert par `CASE-METEO-30`, et l'affichage, couvert par `CASE-METEO-43` ;
- la formulation exacte des messages.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_04_suites_sans_source_gratuite`
**Fichier :** server/tests/tests-integration/meteo/case-meteo-04.test.ts

## Revue du test automatisé

- [ ] Le test relance l'application avec une base vide de données externes pour chaque situation.
- [ ] Dans chaque situation, seule la donnée indiquée n'a pas de source.
- [ ] Le test utilise des sources simulées et l'horloge injectée, sans internet ni attente réelle.
- [ ] Le test vérifie le nom de chaque critère retiré et les critères encore utilisés.
- [ ] Le motif « sans source gratuite » n'est pas confondu avec une panne temporaire.
- [ ] L'administrateur utilise la fonction de saisie ; le test ne modifie pas directement l'état dans la base.
- [ ] Une valeur absente n'est remplacée ni par 0 ni par la date du calcul.
- [ ] Le test vérifie qu'aucun appel n'est envoyé aux sources refusées des situations 1 et 2.
- [ ] Le test échoue si un critère sans source est volontairement gardé ou si son retrait n'est pas signalé.
- [ ] Le test échoue si « S1 » est volontairement désactivé avant la saisie ou si la saisie est ignorée.
- [ ] Le test échoue si une prévision est volontairement inventée.
- [ ] Le test échoue si l'absence de source est volontairement présentée comme une absence de vigilance.
- [ ] Le nom du test contient `CASE_METEO_04`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
