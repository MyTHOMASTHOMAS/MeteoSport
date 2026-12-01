# CASE-AUTH-27 — Consentement jamais pré-coché

**Spécification :** `SPEC-AUTH-05`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Le consentement aux données de forme doit être un choix actif
(`REQ-018`, `R-13`). Si un choix est déjà coché, un utilisateur peut donner son
accord sans s'en rendre compte. Cette fiche couvre la partie interface de `AC-1` ;
l'enregistrement de la date est vérifié par `CASE-AUTH-30`.

## Cas

```gherkin
Étant donné un visiteur à l'étape du consentement de l'inscription
Alors aucun choix de consentement n'est coché
Quand il essaie de continuer sans choisir
Alors il reste à cette étape et aucun choix n'est coché
Quand il choisit d'accepter
Alors seul le choix « accepter » est coché

Étant donné un utilisateur connecté qui avait refusé le consentement à l'inscription
Quand il ouvre le consentement depuis son profil
Alors l'accord n'est pas coché
Et aucune demande d'accord n'a été envoyée
```

## Données

| Élément | Valeur |
|---|---:|
| Parcours 1 | étape du consentement de l'inscription (3 sur 4 dans `ECR-CPT-01`) |
| Choix proposés à l'inscription | accepter ou refuser |
| Parcours 2 | profil de `julien@exemple.re` |
| Consentement de Julien au départ | refusé à l'inscription |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Choix cochés à l'ouverture de l'étape | 0 sur 2 | aucun geste de l'utilisateur |
| Choix cochés après l'essai de continuer | 0 sur 2 | continuer ne vaut pas un choix |
| Choix cochés après avoir accepté | 1 sur 2 | seul « accepter » a été choisi |
| Accord coché à l'ouverture depuis le profil | 0 | le refus à l'inscription ne vaut pas accord |
| Demandes d'accord envoyées depuis le profil | 0 | ouvrir l'écran ne vaut pas accord |

## Ce que ce cas ne vérifie pas

- l'enregistrement de la date d'accord, vérifié par `CASE-AUTH-30` pour l'inscription et par `CASE-AUTH-32` pour le profil ;
- l'enregistrement du choix fait à l'inscription, couvert par `CASE-AUTH-06` ;
- l'inscription avec un consentement refusé, couverte par `CASE-AUTH-05` ;
- la consultation de la politique de confidentialité, couverte par `CASE-AUTH-31` ;
- la formulation exacte des choix affichés.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_27_consentement_jamais_precoche`
**Fichier :** web/tests/tests-composants/auth/case-auth-27.test.tsx

## Revue du test automatisé

- [ ] Le test vérifie tous les choix à l'ouverture de l'étape, avant toute action.
- [ ] Le test essaie de continuer sans choisir et vérifie que l'étape ne change pas.
- [ ] Le test fait un choix actif, sans modifier directement l'état du formulaire.
- [ ] Le test vérifie aussi l'écran ouvert depuis le profil.
- [ ] Le test vérifie que l'ouverture depuis le profil n'envoie aucune demande d'accord.
- [ ] Le test échoue si un choix est volontairement coché par défaut à l'inscription ou dans le profil.
- [ ] Le nom du test contient `CASE_AUTH_27`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
