# CASE-AUTH-29 — Retrait du consentement : données effacées et valeurs par défaut

**Spécification :** `SPEC-AUTH-05`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Retirer son consentement efface réellement l'âge, le poids, la taille et
la VMA (`REQ-019`, `R-13`), puis les valeurs par défaut s'appliquent et sont
signalées (`R-17`). Si cette règle casse, l'application garde ou utilise des données
sans accord. Un nouveau consentement ne doit pas faire revenir les anciennes
valeurs.

## Cas

```gherkin
Étant donné un profil par défaut de 40 ans, 75 kg, 170 cm et une VMA de 12 km/h
Et "julien@exemple.re", qui a donné son consentement
Et son profil : 43 ans, 71,9 kg, 178,4 cm et une VMA de 17,3 km/h
Et "sarah@exemple.re", qui a donné son consentement sans saisir de donnée

# Retrait
Quand Julien et Sarah retirent leur consentement
Alors aucune donnée de forme n'est enregistrée pour eux
Et les anciennes valeurs de Julien ont été effacées de la base
Et le profil utilisé pour leurs calculs est de 40 ans, 75 kg, 170 cm et 12 km/h
Et chacune de ces valeurs est signalée comme valeur par défaut

# Nouveau consentement de Julien
Quand Julien donne de nouveau son consentement
Alors aucune de ses anciennes valeurs ne revient
Quand il enregistre seulement une VMA de 15 km/h
Alors le profil utilisé pour ses calculs est de 40 ans, 75 kg, 170 cm et 15 km/h
Et seules les trois premières valeurs sont signalées comme valeurs par défaut
```

## Données

| Élément | Valeur |
|---|---:|
| Profil par défaut, fixé dans les paramètres du test | 40 ans, 75 kg, 170 cm, VMA de 12 km/h |
| Profil de Julien avant le retrait | 43 ans, 71,9 kg, 178,4 cm, VMA de 17,3 km/h |
| Profil de Sarah avant le retrait | aucune donnée saisie |
| Nouvelle saisie de Julien | VMA de 15 km/h, après le nouveau consentement |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Données enregistrées après les retraits | 0 sur 8 | Julien : 4 − 4 ; Sarah : 0 au départ |
| Valeurs par défaut signalées après les retraits | 8 sur 8 | 2 comptes × 4 valeurs |
| Profil de calcul de Sarah avant et après | identique | les valeurs par défaut s'appliquaient déjà (cas limite 3) |
| Anciennes valeurs après le nouveau consentement | 0 sur 4 | les données effacées ne reviennent pas |
| Données enregistrées après la nouvelle saisie | 1 sur 4 | 0 + 1 : VMA de 15 km/h |
| Valeurs par défaut signalées pour Julien à la fin | 3 sur 4 | 4 − 1 valeur saisie |

## Ce que ce cas ne vérifie pas

- ce que le retrait conserve et sa date, couverts par `CASE-AUTH-30` ;
- la date du nouveau consentement, couverte par `CASE-AUTH-32` ;
- les valeurs par défaut sans retrait de consentement, couvertes par `CASE-AUTH-35` ;
- l'avertissement dans les résultats des calculs, couvert par `CASE-CALC-03`, `CASE-CALC-07` et `CASE-CALC-12` ;
- les valeurs par défaut de l'application, à valider à la recette : celles du test sont des exemples ;
- les sauvegardes, que la démonstration ne prévoit pas (`ADR-004`).

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_29_retrait_efface_donnees_et_retablit_defauts`
**Fichier :** server/tests/tests-integration/auth/case-auth-29.test.ts

## Revue du test automatisé

- [ ] Le test fixe les quatre valeurs par défaut dans les paramètres ; elles sont toutes différentes de celles de Julien.
- [ ] Le test enregistre les données de Julien, puis vérifie qu'elles sont utilisées avant le retrait.
- [ ] Le test vérifie que les données du profil sont effacées, et pas seulement masquées.
- [ ] Le test cherche 71,9, 178,4 et 17,3 dans toutes les tables après le retrait.
- [ ] Le test vérifie la valeur et l'origine de chaque donnée avant et après chaque étape.
- [ ] Le test vérifie l'absence des anciennes valeurs après le nouveau consentement, avant la nouvelle saisie.
- [ ] Le test échoue si l'une des quatre données est volontairement conservée ou seulement masquée.
- [ ] Le test échoue si les anciennes valeurs reviennent volontairement avec le nouveau consentement.
- [ ] Le test échoue si le signalement des valeurs par défaut est volontairement supprimé.
- [ ] Le nom du test contient `CASE_AUTH_29`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
