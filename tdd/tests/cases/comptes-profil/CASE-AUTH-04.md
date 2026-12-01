# CASE-AUTH-04 — Identifiant déjà utilisé : inscription refusée

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Un identifiant ne correspond qu'à un seul compte. Si cette règle casse,
une nouvelle inscription peut créer un doublon ou remplacer le compte d'une autre
personne. Le refus ne doit rien révéler d'autre que l'indisponibilité de
l'identifiant.

## Cas

```gherkin
Étant donné un compte existant "julien@exemple.re"
Et son mot de passe "Sentier-2026" et son classement 1. trail, 2. pêche
Quand un visiteur envoie une inscription valide avec le même identifiant
Et le mot de passe "Lagon-2027" et le classement 1. pêche, 2. trail
Alors l'inscription est refusée
Et le motif indique seulement que l'identifiant est indisponible
Et il existe toujours un seul compte avec cet identifiant
Et son mot de passe et son classement sont inchangés
Et le visiteur n'est pas connecté
```

## Données

| Élément | Valeur |
|---|---:|
| Identifiant des deux inscriptions | `julien@exemple.re` |
| Mot de passe du compte existant | `Sentier-2026` (12 caractères) |
| Mot de passe de la seconde inscription | `Lagon-2027` (10 caractères) |
| Classement du compte existant | 1. trail, 2. pêche |
| Classement de la seconde inscription | 1. pêche, 2. trail |
| Attestation, CGU et consentement de la seconde inscription | cochée, cochées, accordé |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Comptes avec cet identifiant | 1 | 1 + 0 : la seconde inscription est refusée |
| Mot de passe du compte | `Sentier-2026` accepté, `Lagon-2027` refusé | le compte existant n'est pas modifié |
| Classement du compte | 1. trail, 2. pêche | le compte existant n'est pas modifié |
| Informations du compte dans le refus | aucune | seule l'indisponibilité de l'identifiant est indiquée (cas limite 2) |
| État de session du visiteur | non connecté | aucun compte n'est créé pour lui |

## Ce que ce cas ne vérifie pas

- le message neutre à la connexion et à la réinitialisation, couvert par `CASE-AUTH-10`, `CASE-AUTH-16` et `CASE-AUTH-26` ;
- la nouvelle inscription après la suppression d'un compte, couverte par `CASE-AUTH-67` ;
- un identifiant qui ne diffère que par les majuscules : la spec ne définit pas ce cas, voir `P-11` dans le [sommaire](./sommaire.md) ;
- la formulation exacte du message affiché.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_04_identifiant_deja_utilise_inscription_refusee`
**Fichier :** server/tests/tests-integration/auth/case-auth-04.test.ts

## Revue du test automatisé

- [ ] La seconde inscription est valide, sauf pour son identifiant déjà utilisé.
- [ ] Les deux inscriptions ont des mots de passe et des classements différents.
- [ ] Le test vérifie l'état de session du visiteur avant tout essai de connexion.
- [ ] Le test vérifie que le compte existant garde son mot de passe et son classement.
- [ ] Le test vérifie que le refus ne contient aucune autre donnée du compte existant.
- [ ] Le test échoue si le contrôle d'unicité de l'identifiant est volontairement supprimé du code, y compris en base.
- [ ] Le nom du test contient `CASE_AUTH_04`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
