# CASE-AUTH-37 — Classement enregistré à l'inscription et modifiable

**Spécification :** `SPEC-AUTH-07`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Chaque utilisateur choisit l'ordre de ses sports favoris à l'inscription
et peut le modifier (`REQ-017`). Si cette règle casse, le comparateur peut
départager deux activités avec un ordre que l'utilisateur n'a pas choisi.

## Cas

```gherkin
Étant donné aucun compte enregistré
Quand "julien@exemple.re" s'inscrit avec le classement 1. trail, 2. pêche
Et que "sarah@exemple.re" s'inscrit avec le classement 1. pêche, 2. trail
Alors le classement enregistré de chacun est celui choisi à l'inscription
Quand Julien choisit 1. pêche, 2. trail depuis son profil
Alors la modification est acceptée
Et son classement enregistré et celui de son profil sont 1. pêche, 2. trail
Quand Sarah choisit 1. trail, 2. pêche depuis son profil
Alors la modification est acceptée
Et son classement enregistré et celui de son profil sont 1. trail, 2. pêche
Et le classement de Julien reste 1. pêche, 2. trail
```

## Données

| Élément | Valeur |
|---|---:|
| Classement de Julien à l'inscription | 1. trail, 2. pêche |
| Classement de Sarah à l'inscription | 1. pêche, 2. trail |
| Nouveau classement de Julien | 1. pêche, 2. trail |
| Nouveau classement de Sarah | 1. trail, 2. pêche |
| Autres informations des inscriptions | valides et complètes |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Classements enregistrés à l'inscription | 2 ordres différents | 1 ordre pour chaque compte |
| Modifications acceptées | 2 sur 2 | 1 pour Julien + 1 pour Sarah |
| Classements enregistrés à la fin | 2 | 2 comptes × 1 classement ; l'ancien est remplacé |
| Classement final de Julien | 1. pêche, 2. trail | ordre choisi dans son profil |
| Classement final de Sarah | 1. trail, 2. pêche | ordre choisi dans son profil |

## Ce que ce cas ne vérifie pas

- un classement absent ou incomplet à l'inscription, couvert par `CASE-AUTH-08` ;
- deux sports au même rang, couverts par `CASE-AUTH-38` ;
- le classement retrouvé sur un autre appareil, couvert par `CASE-AUTH-13` ;
- le classement conservé après le retrait du consentement, couvert par `CASE-AUTH-30` ;
- l'utilisation du classement dans le comparateur, couverte par `CASE-COMP-03` ;
- la confirmation de l'ordre affiché par défaut, couverte par `CASE-AUTH-72`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_37_classement_enregistre_et_modifiable`
**Fichier :** server/tests/tests-integration/auth/case-auth-37.test.ts

## Revue du test automatisé

- [ ] Le test inscrit deux comptes avec des ordres opposés.
- [ ] Le test vérifie les deux classements en base après les inscriptions, avant toute modification.
- [ ] Le test modifie les classements avec la fonction du profil, sans écrire en base.
- [ ] Après chaque modification, le test vérifie les deux classements en base et relit le profil du compte modifié.
- [ ] Le test échoue si l'ordre choisi à l'inscription est volontairement remplacé par un ordre fixe.
- [ ] Le test échoue si la modification n'est volontairement pas enregistrée ou change le classement de l'autre compte.
- [ ] Le nom du test contient `CASE_AUTH_37`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
