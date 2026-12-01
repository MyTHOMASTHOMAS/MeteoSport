# CASE-AUTH-38 — Deux sports au même rang : classement refusé

**Spécification :** `SPEC-AUTH-07`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Le trail et la pêche ne peuvent pas avoir le même rang (`REQ-017`). Si
cette règle casse, le classement ne permet plus de départager deux activités
équivalentes.

## Cas

```gherkin
Étant donné aucun compte "julien@exemple.re"
Et le compte "sarah@exemple.re" avec le classement 1. pêche, 2. trail
Quand Julien envoie une inscription valide, sauf son classement <classement>
Alors son inscription est refusée
Et le message indique que les rangs doivent être différents
Et aucun compte n'est créé pour Julien
Quand Sarah envoie <classement> depuis son profil
Alors la modification est refusée
Et le message indique que les rangs doivent être différents
Et son classement reste 1. pêche, 2. trail

Exemples :
  | classement         |
  | 1. trail, 1. pêche |
  | 2. trail, 2. pêche |
```

## Données

| Élément | Valeur |
|---|---:|
| Premier classement non valide | trail au rang 1, pêche au rang 1 |
| Second classement non valide | trail au rang 2, pêche au rang 2 |
| Inscription de Julien | `julien@exemple.re`, valide sauf le classement |
| Compte de Sarah | `sarah@exemple.re`, classement 1. pêche, 2. trail |
| Format d'envoi prévu | un rang par sport, à confirmer ; avec une liste ordonnée, les deux essais deviennent « trail, trail » et « pêche, pêche » |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Demandes refusées | 4 | 2 classements × 2 parcours |
| Comptes de Julien après chaque essai | 0 | 0 + 0 : l'inscription est refusée |
| Classement de Sarah après chaque essai | 1. pêche, 2. trail | aucune modification n'est enregistrée |
| Rangs différents dans chaque demande, avec un rang par sport | 1 au lieu de 2 | les deux sports ont le même rang |

## Ce que ce cas ne vérifie pas

- un classement absent ou avec un seul sport, couvert par `CASE-AUTH-08` ;
- l'enregistrement et la modification d'un classement valide, couverts par `CASE-AUTH-37` ;
- des rangs autres que 1 et 2, ou un autre sport, que cet AC ne vise pas ;
- le format d'envoi du classement, qu'aucun document ne définit ;
- la formulation exacte du message.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_38_meme_rang_pour_deux_sports_refuse`
**Fichier :** server/tests/tests-integration/auth/case-auth-38.test.ts

## Revue du test automatisé

- [ ] Le test essaie les deux classements à l'inscription et dans le profil, directement sur le serveur.
- [ ] Dans chaque inscription, seul le classement n'est pas valide.
- [ ] Avec un rang par sport, chaque demande contient bien les deux sports. Avec une liste ordonnée, elle contient deux fois le même sport.
- [ ] Le test vérifie que chaque refus concerne le classement.
- [ ] Après chaque refus, le test vérifie en base qu'aucun compte n'est créé pour Julien et que le classement de Sarah est inchangé.
- [ ] Le test échoue si le contrôle des rangs est volontairement supprimé de l'inscription ou du profil.
- [ ] Le nom du test contient `CASE_AUTH_38`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
