# CASE-METEO-01 — Fiche complète et couverture de La Réunion pour chaque source

**Spécification :** `SPEC-METEO-01`
**Critère d'acceptation :** `AC-1` ; cas limites 4 et 6
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Chaque source appelée par l'application couvre La Réunion (contrainte 4) et a une
fiche complète, que l'équipe présente au client (`REQ-113`). Si cette règle casse,
l'application peut utiliser une source que personne n'a vérifiée, ou oublier une
mention exigée. Jusqu'à la rédaction du catalogue, les contrôles du document réel
restent marqués `todo` (décision `P-3`).

## Cas

```gherkin
Étant donné la liste des sources appelées par l'application

# Document réel
Étant donné le document « tdd/docs/catalogue-sources.md », une fois rédigé
Quand on compare les sources appelées aux fiches du document
Alors chaque source appelée a une seule fiche
Et les huit champs de cette fiche sont remplis, sans valeur provisoire
Et la fiche indique que La Réunion est couverte et explique comment cela a été vérifié
Et la mention à afficher est la même dans la fiche et dans la configuration de l'application

# Le contrôle accepte un catalogue correct
Étant donné une application de test qui appelle les sources « T1 » et « T2 »
Et un petit catalogue complet, où « T1 » exige la mention « Données T1 »
Et « T2 », qui n'exige aucune mention et n'a pas de quota quotidien publié
Et la fiche de « T2 », qui l'indique et donne le plafond fixé par l'équipe
Quand on contrôle ce catalogue
Alors il est accepté

# Le contrôle détecte les erreurs
Quand on contrôle séparément des copies contenant chacune une de ces erreurs :
  | n° | source | erreur dans la copie                                      |
  | 1  | T1     | le producteur est vide                                    |
  | 2  | T1     | les données fournies sont vides                           |
  | 3  | T1     | la fréquence de mise à jour est vide                      |
  | 4  | T1     | les quotas sont vides                                     |
  | 5  | T1     | les conditions d'utilisation sont vides                   |
  | 6  | T1     | la mention à afficher est vide                            |
  | 7  | T1     | la justification de la fiabilité est vide                 |
  | 8  | T1     | la couverture de La Réunion est vide                      |
  | 9  | T1     | la justification de la fiabilité vaut « à définir »       |
  | 10 | T1     | la fiche indique que La Réunion n'est pas couverte        |
  | 11 | T1     | La Réunion est indiquée comme couverte, sans dire comment |
  | 12 | T1     | la mention de la fiche est « Données T2 »                 |
  | 13 | T1     | la source a deux fiches                                   |
  | 14 | T2     | la source n'a pas de fiche                                |
  | 15 | T2     | aucun quota quotidien publié ni plafond fixé par l'équipe |
Alors chaque copie est refusée et le résultat nomme la source et l'erreur
```

## Données

| Élément | Valeur |
|---|---:|
| Document réel | `tdd/docs/catalogue-sources.md` (`ADR-005`, point 7), à créer |
| Sources appelées | nombre N, lu dans le registre des sources de l'application |
| Champs vérifiés | producteur, données fournies, fréquence de mise à jour, quotas, conditions d'utilisation, mention à afficher, justification de la fiabilité, couverture de La Réunion |
| Couverture de La Réunion | « oui » ou « non », avec la manière dont elle a été vérifiée |
| Mention à afficher | texte exact exigé par la source, ou « aucune » |
| `T1` dans l'application de test | mention « Données T1 » |
| `T2` dans l'application de test | aucune mention |
| Quotas de `T1` | 1 000 appels par jour |
| Quotas de `T2` | 60 appels par minute, pas de quota quotidien publié, plafond de l'équipe : 200 appels par jour |
| Copies contenant une erreur | 15, gardées seulement dans le test |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Sources appelées avec une seule fiche complète | N sur N, avec N > 0 | une fiche par source |
| Champs remplis par fiche | 8 sur 8 | un par élément de la liste ci-dessus |
| Sources appelées qui couvrent La Réunion | N sur N | contrainte 4 |
| Mentions identiques dans la fiche et dans l'application | N sur N | « aucune » correspond à l'absence de mention |
| Catalogue de test correct | accepté | 2 sources, 2 fiches complètes |
| Quotas de `T2` dans ce catalogue | acceptés | l'absence de quota quotidien est indiquée et le plafond est fixé (`P-15`) |
| Copies incorrectes | 15 refusées sur 15 | 8 champs vides et 7 autres erreurs |

## Ce que ce cas ne vérifie pas

- la gratuité des sources, couverte par `CASE-METEO-02` ;
- la comparaison des appels estimés avec les quotas, couverte par `CASE-METEO-03` ;
- les suites de l'absence d'une source gratuite qui couvre La Réunion, couvertes par `CASE-METEO-04` ;
- les critères de pêche, la méthode du solunaire, la cotation et les points d'eau, couverts par `CASE-METEO-06` ;
- l'affichage des mentions, couvert par `CASE-METEO-36` ;
- l'exactitude des informations, la compatibilité des conditions avec l'usage prévu et leur évolution, vérifiées pendant la revue du catalogue avec le client ;
- la mise en forme exacte du document.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_01_fiche_complete_et_couverture_de_chaque_source`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-01.test.ts

## Revue du test automatisé

- [ ] Jusqu'à la rédaction du catalogue, seuls les contrôles du document réel sont marqués `todo`, et `npm run tracabilite` le signale.
- [ ] Les contrôles du catalogue de test sont actifs dès le départ.
- [ ] Avant de clore `AC-1`, l'équipe retire `todo` et vérifie que tous les contrôles réussissent.
- [ ] Le test lit les sources et leurs mentions dans l'application ; il ne les recopie pas dans son code.
- [ ] Le test échoue si la liste des sources appelées est vide.
- [ ] Le même contrôle est utilisé pour le document réel et les catalogues de test.
- [ ] Chaque copie incorrecte ne contient qu'une erreur, et le résultat nomme la source et l'erreur.
- [ ] Le test n'appelle aucune adresse internet.
- [ ] Le test échoue si le contrôle d'un des huit champs est volontairement supprimé.
- [ ] Le test échoue si une source qui ne couvre pas La Réunion est volontairement acceptée.
- [ ] Le test échoue si une source sans fiche ou avec deux fiches est volontairement acceptée.
- [ ] Le test échoue si la comparaison des mentions est volontairement supprimée.
- [ ] Le nom du test contient `CASE_METEO_01`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
