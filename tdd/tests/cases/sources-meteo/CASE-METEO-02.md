# CASE-METEO-02 — Aucune source payante dans le catalogue

**Spécification :** `SPEC-METEO-01`
**Critère d'acceptation :** `AC-2` ; cas limites 1 et 5
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Les données utilisées par l'application ne coûtent rien, et aucune source payante
n'est admise (`REQ-102`, contrainte 2). Un essai gratuit ou un quota facturé en cas
de dépassement n'est donc pas accepté. Si cette règle casse, le client peut avoir
des frais imprévus. Jusqu'à la rédaction du catalogue, les contrôles du document
réel restent marqués `todo` (décision `P-3`).

## Cas

```gherkin
# Document réel
Étant donné le document « tdd/docs/catalogue-sources.md », une fois rédigé
Quand on contrôle chaque fiche de source externe du document
Alors toutes les sources sont gratuites pour l'usage prévu

# Le contrôle accepte des sources gratuites
Étant donné un petit catalogue de test avec les sources gratuites « T1 » et « T2 »
Et « T1 », qui propose aussi une offre payante facultative
Et « T2 », qui demande un compte gratuit et une clé
Quand on contrôle ce catalogue
Alors il est accepté

# Le contrôle refuse les sources payantes
Quand on contrôle séparément des copies où la fiche de « T1 » contient une de ces erreurs :
  | n° | erreur dans la copie                                    |
  | 1  | le coût est de 5 € par mois                             |
  | 2  | le coût est vide                                        |
  | 3  | le coût vaut « à définir »                              |
  | 4  | la gratuité est limitée à 30 jours                      |
  | 5  | la durée de la gratuité est vide                        |
  | 6  | les appels au-delà du quota sont facturés               |
  | 7  | l'effet d'un dépassement du quota est vide              |
  | 8  | un abonnement payant est obligatoire pour l'usage prévu |
  | 9  | le besoin d'un abonnement payant est vide               |
Alors chaque copie est refusée et le résultat nomme « T1 » et l'erreur

# Source devenue payante
Étant donné que la copie 1 correspond à « T1 » devenue payante
Quand on retire « T1 » de cette copie, puis qu'on contrôle de nouveau le catalogue
Alors il est accepté
```

## Données

| Élément | Valeur |
|---|---:|
| Document réel | `tdd/docs/catalogue-sources.md` (`ADR-005`, point 7), à créer |
| Fiches du document réel | nombre N de sources externes |
| Champs vérifiés | coût, durée de la gratuité, effet d'un dépassement du quota, abonnement payant obligatoire |
| Valeurs acceptées | 0 € ; sans limite de durée ; appels refusés sans frais, ou « aucun quota » ; non |
| Usage prévu | public et non commercial, dans les quotas |
| Autres champs du catalogue de test | complets et corrects |
| Copies contenant une erreur | 9, gardées seulement dans le test |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fiches du document réel acceptées | N sur N, avec N > 0 | les 4 champs ont une valeur acceptée |
| Coût total des sources du document réel | 0 € | N × 0 € |
| Catalogue de test correct | accepté | 2 sources à 0 € ; l'offre payante de `T1` est facultative et le compte de `T2` est gratuit |
| Copies incorrectes | 9 refusées sur 9 | 4 champs vides, 1 valeur provisoire et 4 valeurs non gratuites |
| Catalogue sans `T1` | accepté | il ne reste que `T2`, à 0 € |

## Ce que ce cas ne vérifie pas

- les autres champs des fiches, couverts par `CASE-METEO-01` ;
- le nombre d'appels, couvert par `CASE-METEO-03`, et leur arrêt au plafond, couvert par `CASE-METEO-35` ;
- les suites de l'absence d'une source gratuite, couvertes par `CASE-METEO-04` ;
- la gratuité des dépendances, des services et des outils, couverte par `CASE-ARCH-36` ;
- les prix réels et leur évolution, vérifiés pendant la revue du catalogue, sans appel à internet.

---

## Test automatisé

**Nom attendu :**
`test_CASE_METEO_02_aucune_source_payante`
**Fichier :** server/tests/tests-unitaires/meteo/case-meteo-02.test.ts

## Revue du test automatisé

- [ ] Jusqu'à la rédaction du catalogue, seuls les contrôles du document réel sont marqués `todo`, et `npm run tracabilite` le signale.
- [ ] Les contrôles du catalogue de test sont actifs dès le départ.
- [ ] Avant de clore `AC-2`, l'équipe retire `todo` et vérifie que tous les contrôles réussissent.
- [ ] Le test échoue si le document réel ne contient aucune fiche de source externe.
- [ ] Le même contrôle est utilisé pour le document réel et les catalogues de test.
- [ ] Chaque copie incorrecte ne contient qu'une erreur, et le résultat nomme la source et l'erreur.
- [ ] Le catalogue de test avec une offre payante facultative et un compte gratuit est accepté.
- [ ] Le catalogue sans `T1` est contrôlé de nouveau, sans réutiliser le résultat précédent.
- [ ] Le test échoue si une source à 5 € par mois est volontairement acceptée.
- [ ] Le test échoue si un essai gratuit, un dépassement facturé ou un abonnement obligatoire est volontairement accepté.
- [ ] Le test échoue si une valeur vide ou provisoire est volontairement considérée comme gratuite.
- [ ] Le nom du test contient `CASE_METEO_02`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
