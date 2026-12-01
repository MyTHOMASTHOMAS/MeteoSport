# CASE-AUTH-32 — Consentement donné depuis le profil : saisie permise et date enregistrée

**Spécification :** `SPEC-AUTH-05`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Un utilisateur qui a refusé ou retiré son consentement peut le donner plus
tard depuis son profil, par décision de l'équipe. Si cette règle casse, il ne peut
plus personnaliser ses calculs, ou l'équipe perd la preuve de son accord. Un nouvel
accord doit s'ajouter à l'historique, sans remplacer les dates précédentes.

## Cas

```gherkin
Étant donné "julien@exemple.re", inscrit le 15/01/2027 en refusant le consentement
Et "sarah@exemple.re", inscrite le même jour en donnant son consentement
Et Sarah a retiré son consentement le 18/01/2027
Quand Julien et Sarah se connectent le 20/01/2027 à 10h00
Et qu'ils donnent leur consentement depuis leur profil
Alors leurs deux consentements sont en cours
Et le seul accord de Julien est daté du 20/01/2027
Et l'historique de Sarah contient, dans l'ordre :
  | événement | date       |
  | accord    | 15/01/2027 |
  | retrait   | 18/01/2027 |
  | accord    | 20/01/2027 |
Quand chacun enregistre une VMA de 14 km/h
Alors les deux demandes sont acceptées et les deux VMA sont enregistrées
```

## Données

| Élément | Valeur |
|---|---:|
| Inscription des deux comptes | 15/01/2027 à 10h00 (La Réunion) |
| Choix de Julien à l'inscription | refus |
| Choix de Sarah à l'inscription | accord |
| Retrait de Sarah | 18/01/2027 à 10h00 (La Réunion) |
| Accords depuis le profil | 20/01/2027 à 10h00 (La Réunion) |
| VMA enregistrée ensuite par chacun | 14 km/h |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Consentements en cours | 2 sur 2 | un par compte |
| Dates dans l'historique de Julien | 1 | 0 accord à l'inscription + 1 depuis le profil |
| Date d'accord de Julien | 20/01/2027 | date de l'accord, et pas de l'inscription |
| Dates dans l'historique de Sarah | 3 | 1 accord + 1 retrait + 1 nouvel accord |
| VMA enregistrées | 2 sur 2 | 14 km/h pour chaque compte, avec un consentement en cours |

## Ce que ce cas ne vérifie pas

- l'état des champs à l'écran avant et après l'accord : voir `P-18` dans le [sommaire](./sommaire.md) ;
- l'accord non coché à l'ouverture depuis le profil, couvert par `CASE-AUTH-27` ;
- le refus de la saisie sans consentement, couvert par `CASE-AUTH-28` ;
- les anciennes valeurs qui ne reviennent pas, couvertes par `CASE-AUTH-29` ;
- la date d'accord à l'inscription et ce que le retrait conserve, couverts par `CASE-AUTH-30` ;
- un nouvel accord alors que le consentement est déjà en cours, que la spec ne définit pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_32_consentement_depuis_profil_et_date_enregistree`
**Fichier :** server/tests/tests-integration/auth/case-auth-32.test.ts

## Revue du test automatisé

- [ ] Le test utilise les fonctions de l'application pour l'inscription, le retrait et les accords.
- [ ] Le test fait avancer l'horloge injectée aux trois dates et ouvre une nouvelle session avant chaque action après l'inscription.
- [ ] Le test vérifie les événements, leur ordre et leurs dates dans les données enregistrées.
- [ ] La date d'accord de Julien est différente de sa date d'inscription.
- [ ] Le test enregistre une VMA valide après chaque nouvel accord et la vérifie en base.
- [ ] Le test échoue si l'accord depuis le profil est volontairement refusé ou si sa date n'est pas enregistrée.
- [ ] Le test échoue si la date d'inscription est volontairement utilisée pour l'accord de Julien.
- [ ] Le test échoue si le nouvel accord de Sarah remplace volontairement une date précédente.
- [ ] Le nom du test contient `CASE_AUTH_32`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
