# CASE-AUTH-36 — Origine de chaque valeur indiquée dans le profil

**Spécification :** `SPEC-AUTH-06`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Le profil indique si chaque valeur a été saisie ou si elle est remplacée
par une valeur par défaut (`R-17`). Si cette règle casse, l'utilisateur ne sait pas
quelles données personnalisent ses calculs ni lesquelles il peut compléter.

## Cas

```gherkin
Étant donné l'utilisateur connecté "julien@exemple.re", dont le consentement est en cours
Et un profil par défaut de 40 ans, 75 kg, 170 cm et une VMA de 12 km/h
Et un âge de 34 ans et une VMA de 12 km/h, tous deux saisis
Et aucun poids ni aucune taille saisis
Quand il ouvre son profil
Alors l'âge et la VMA sont indiqués comme « saisie »
Et le poids et la taille sont indiqués comme « par défaut »
Quand il efface sa VMA depuis cet écran
Alors la VMA est indiquée comme « par défaut »
Et les indications des trois autres données n'ont pas changé
```

## Données

| Élément | Valeur |
|---|---:|
| Utilisateur connecté | `julien@exemple.re`, consentement en cours |
| Profil par défaut, fixé dans les paramètres du test | 40 ans, 75 kg, 170 cm, VMA de 12 km/h |
| Données saisies au départ | 34 ans, VMA de 12 km/h |
| Données absentes au départ | poids et taille |
| Réponses du serveur | simulées, avec la valeur et l'origine de chaque donnée avant et après l'effacement |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Indications affichées à chaque étape | 4 | une par donnée |
| Indications à l'ouverture | 2 « saisie » et 2 « par défaut » | 2 + 2 = 4 données |
| VMA de 12 km/h à l'ouverture | « saisie » | saisie, même si elle est égale à la valeur par défaut |
| Indications après l'effacement | 1 « saisie » et 3 « par défaut » | 2 − 1 et 2 + 1 |

## Ce que ce cas ne vérifie pas

- le choix de la valeur et de son origine par le serveur, couvert par `CASE-AUTH-35` ;
- l'effacement en base, couvert par `CASE-AUTH-33` ;
- les champs du profil selon le consentement, couverts par `CASE-AUTH-75` ;
- l'avertissement dans les résultats des calculs, couvert par `CASE-CALC-03`, `CASE-CALC-07` et `CASE-CALC-12` ;
- le niveau déduit de la VMA, couvert par `CASE-CALC-06` et `CASE-CALC-07`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_36_profil_indique_valeur_saisie_ou_par_defaut`
**Fichier :** web/tests/tests-composants/auth/case-auth-36.test.tsx

## Revue du test automatisé

- [ ] Le test ouvre le profil d'un utilisateur connecté et simule seulement les réponses du serveur.
- [ ] Le test vérifie que chaque indication est associée à la bonne donnée, sans seulement compter les textes.
- [ ] La VMA saisie est égale à la valeur par défaut, mais est indiquée comme « saisie ».
- [ ] Le test efface la VMA depuis l'écran et vérifie les quatre indications affichées ensuite.
- [ ] Le test échoue si l'indication d'une des quatre données est volontairement supprimée.
- [ ] Le test échoue si l'écran déduit volontairement l'origine en comparant la valeur à celle par défaut.
- [ ] Le test échoue si les indications ne sont volontairement pas mises à jour après l'effacement.
- [ ] Le nom du test contient `CASE_AUTH_36`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
