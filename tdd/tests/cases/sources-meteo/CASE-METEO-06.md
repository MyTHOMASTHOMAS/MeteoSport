# CASE-METEO-06 — Origine de chaque critère de pêche, de la cotation et des points d'eau

**Spécification :** `SPEC-METEO-01`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le catalogue indique l'origine de chaque critère de pêche : une source gratuite,
une méthode de calcul ou la mention « sans source » (`REQ-024`, `REQ-113`). Le
calcul du solunaire par l'application est une décision de l'équipe. Les sources
externes de la cotation et des points d'eau y figurent aussi. La clarté de l'eau
n'a pas de source externe : elle est estimée à partir des pluies (`R-10`). Si cette
règle casse, une donnée peut être utilisée sans origine connue. Jusqu'à la
rédaction du catalogue, les contrôles du document réel restent marqués `todo`
(décision `P-3`).

## Cas

```gherkin
Étant donné les critères « vent », « houle », « marée », « solunaire » et « pluie »
Et les besoins « cotation officielle » et « points d'eau »

# Document réel
Étant donné le document « tdd/docs/catalogue-sources.md », une fois rédigé
Quand on contrôle ces sept éléments dans le document
Alors chaque critère figure une seule fois, avec une source, une méthode de calcul ou « sans source »
Et la cotation et les points d'eau figurent chacun une seule fois, avec une source ou « aucune source externe »
Et chaque source citée a une fiche dans le document
Et chaque méthode de calcul est décrite et cite une référence publique
Et l'origine de chaque critère est la même dans le document et dans l'application
Et aucune source externe n'est demandée pour la clarté de l'eau

# Le contrôle accepte un catalogue correct
Étant donné une application de test et un petit catalogue avec les mêmes origines pour les critères :
  | élément             | origine                                        |
  | vent                | source « T1 »                                  |
  | houle               | source « T2 »                                  |
  | marée               | sans source                                    |
  | solunaire           | méthode de calcul, avec une référence publique |
  | pluie               | source « T1 »                                  |
  | cotation officielle | source « T3 »                                  |
  | points d'eau        | aucune source externe                          |
Et une fiche pour « T1 », « T2 » et « T3 », mais aucune source pour la clarté
Quand on contrôle ce catalogue
Alors il est accepté

# Le contrôle détecte les erreurs
Quand on contrôle séparément des copies contenant chacune une de ces erreurs :
  | n° | élément             | erreur dans la copie                                    |
  | 1  | pluie               | l'élément est absent                                    |
  | 2  | vent                | l'élément figure deux fois                              |
  | 3  | houle               | l'origine est vide                                      |
  | 4  | houle               | l'origine vaut « à définir »                            |
  | 5  | houle               | « source T2 » et « sans source » sont indiqués ensemble |
  | 6  | houle               | la source citée, « T4 », n'a pas de fiche               |
  | 7  | solunaire           | la méthode n'est pas décrite                            |
  | 8  | solunaire           | la méthode ne cite aucune référence publique            |
  | 9  | houle               | « sans source », alors que l'application utilise « T2 » |
  | 10 | vent                | source « T2 », alors que l'application utilise « T1 »   |
  | 11 | cotation officielle | l'élément est absent                                    |
  | 12 | points d'eau        | la source citée, « T4 », n'a pas de fiche               |
Alors chaque copie est refusée et le résultat nomme l'élément et l'erreur
```

## Données

| Élément | Valeur |
|---|---:|
| Document réel | `tdd/docs/catalogue-sources.md` (`ADR-005`, point 7), à créer |
| Critères de pêche vérifiés | 5, sans la clarté de l'eau ni la distance |
| Autres besoins vérifiés | 2 : cotation officielle et points d'eau |
| Origine des critères dans l'application | lue dans sa configuration et dans le registre des sources |
| Fiches du catalogue de test | `T1`, `T2` et `T3`, complètes et gratuites |
| Copies contenant une erreur | 12, gardées seulement dans le test |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Éléments trouvés dans le document réel | 7 sur 7, une fois chacun | 5 critères + 2 autres besoins |
| Critères avec la même origine dans l'application | 5 sur 5 | vent, houle, marée, solunaire et pluie |
| Fiches manquantes pour les sources citées | 0 | une fiche par source citée |
| Catalogue de test correct | accepté | 3 critères avec une source, 1 avec une méthode, 1 sans source, et 2 autres besoins |
| Source demandée pour la clarté | 0 | estimée à partir des pluies |
| Copies incorrectes | 12 refusées sur 12 | une erreur par copie |

## Ce que ce cas ne vérifie pas

- le contenu des fiches et la couverture de La Réunion, couverts par `CASE-METEO-01`, et la gratuité, couverte par `CASE-METEO-02` ;
- le retrait d'un critère sans source pendant une recommandation, couvert par `CASE-METEO-04`, et son effet sur le classement, couvert par `CASE-PECHE-02` ;
- le calcul de la lune et du soleil, couvert par `CASE-METEO-37` ;
- l'estimation de la clarté de l'eau, couverte par `CASE-PECHE-02` ;
- l'origine réelle des cotations et des points d'eau importés, car les fichiers d'import n'existent pas encore : elle est vérifiée pendant la revue du catalogue ;
- la qualité scientifique de la méthode et de sa référence, relue par l'équipe et le client.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_06_origine_des_criteres_et_autres_donnees`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-06.test.ts

## Revue du test automatisé

- [ ] Jusqu'à la rédaction du catalogue, seuls les contrôles du document réel sont marqués `todo`, et `npm run tracabilite` le signale.
- [ ] Les contrôles du catalogue de test sont actifs dès le départ.
- [ ] Avant de clore `AC-6`, l'équipe retire `todo` et vérifie que tous les contrôles réussissent.
- [ ] La liste des sept éléments est écrite dans le test : si l'un d'eux est retiré de l'application ou du document, le test échoue.
- [ ] Le test lit l'origine des critères dans l'application ; il ne la recopie pas dans son code.
- [ ] Le même contrôle est utilisé pour le document réel et les catalogues de test.
- [ ] Chaque copie incorrecte ne contient qu'une erreur, et le résultat nomme l'élément et l'erreur.
- [ ] Le catalogue de test est accepté sans source pour la clarté.
- [ ] Le test n'appelle aucune adresse internet.
- [ ] Le test échoue si un élément absent, en double ou sans origine est volontairement accepté.
- [ ] Le test échoue si une source sans fiche ou une méthode incomplète est volontairement acceptée.
- [ ] Le test échoue si une origine différente de celle de l'application est volontairement acceptée.
- [ ] Le nom du test contient `CASE_METEO_06`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
