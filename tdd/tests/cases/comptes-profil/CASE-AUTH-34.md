# CASE-AUTH-34 — Valeurs hors plage refusées, bornes acceptées

**Spécification :** `SPEC-AUTH-06`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Les calculs ne doivent pas utiliser une valeur impossible, comme un poids
de 500 kg (`REQ-016`). Les deux bornes de chaque plage sont acceptées. Si cette
règle casse, les temps et les quantités proposés peuvent être faux, ou des
utilisateurs ne peuvent pas saisir une valeur acceptée. Un âge refusé ne change pas
l'attestation d'âge.

## Cas

```gherkin
Étant donné "julien@exemple.re", avec son attestation et son consentement
Et avant chaque essai, son profil est de 35 ans, 70 kg, 175 cm et 14 km/h
Quand il envoie séparément chaque valeur à refuser du tableau :
  | donnée | trop petite | trop grande  | négative |
  | âge    | 14          | 101          | -1       |
  | poids  | 29,9        | 250,1 et 500 | -1       |
  | taille | 119,9       | 230,1        | -1       |
  | VMA    | 5,9         | 25,1         | -1       |
Alors chaque valeur est refusée avec un message qui indique la plage acceptée
Et son profil n'a pas changé
Et après l'essai avec 14 ans, son compte et son attestation n'ont pas changé
Quand il envoie séparément chacune des bornes du tableau :
  | donnée | borne basse | borne haute |
  | âge    | 15          | 100         |
  | poids  | 30          | 250         |
  | taille | 120         | 230         |
  | VMA    | 6           | 25          |
Alors chaque borne est acceptée et enregistrée
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re`, attestation donnée et consentement en cours |
| Profil avant chaque essai | 35 ans, 70 kg, 175 cm, VMA de 14 km/h |
| Âge accepté | 15 à 100 ans |
| Poids accepté | 30 à 250 kg |
| Taille acceptée | 120 à 230 cm |
| VMA acceptée | 6 à 25 km/h |
| Statut des quatre plages | proposées par l'équipe, à valider à la recette |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Valeurs juste hors des bornes | 8 refusées | 4 données × 2 bornes |
| Autres valeurs hors plage | 5 refusées | 4 négatives + le poids de 500 kg |
| Total des valeurs refusées | 13 | 8 + 5 |
| Bornes acceptées | 8 | 4 données × 2 bornes |
| Profils modifiés par une valeur refusée | 0 | 13 × 0 |
| Compte et attestation après l'essai avec 14 ans | inchangés | 14 < 15 : l'âge du profil est refusé, mais l'attestation est séparée |

## Ce que ce cas ne vérifie pas

- les valeurs non numériques et les nombres décimaux dans la plage, couverts par `CASE-AUTH-66` ;
- l'obligation d'attester son âge à l'inscription, couverte par `CASE-AUTH-03` ;
- la saisie et la modification de valeurs courantes, couvertes par `CASE-AUTH-33` ;
- l'affichage des messages dans le formulaire ;
- la formulation exacte des messages et les plages finales, à valider à la recette.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_34_valeurs_hors_plage_refusees_bornes_acceptees`
**Fichier :** server/tests/tests-integration/auth/case-auth-34.test.ts

## Revue du test automatisé

- [ ] Le test rétablit le profil de départ avant chaque essai.
- [ ] Le test envoie une seule donnée à tester par essai, directement au serveur.
- [ ] Le test essaie les 13 valeurs refusées et les 8 bornes acceptées.
- [ ] Le test contient les valeurs attendues, sans les déduire des limites définies dans le code.
- [ ] Pour chaque refus, le test vérifie que le message indique les deux bornes de la donnée concernée.
- [ ] Après chaque refus, le test vérifie que les quatre données sont inchangées en base.
- [ ] Après l'essai avec 14 ans, le test vérifie aussi le compte et l'attestation.
- [ ] Le test vérifie que chaque borne acceptée est enregistrée en base.
- [ ] Le test échoue si le contrôle d'une borne est volontairement supprimé du serveur.
- [ ] Le test échoue si une borne est volontairement exclue des valeurs acceptées.
- [ ] Le nom du test contient `CASE_AUTH_34`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
