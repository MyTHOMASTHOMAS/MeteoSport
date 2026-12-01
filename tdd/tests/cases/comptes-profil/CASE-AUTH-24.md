# CASE-AUTH-24 — Mot de passe de moins de 8 caractères : refusé

**Spécification :** `SPEC-AUTH-04`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Un mot de passe doit contenir au moins 8 caractères, par décision de
l'équipe. Si cette règle casse à l'inscription ou à la réinitialisation, un compte
peut avoir un mot de passe facile à deviner. Un mot de passe d'exactement
8 caractères doit être accepté.

## Cas

```gherkin
Étant donné aucun compte "julien@exemple.re"
Et le compte "sarah@exemple.re" avec le mot de passe "Mafate-2025"

# Inscription
Quand Julien envoie une inscription valide, sauf son mot de passe "Court-7"
Alors l'inscription est refusée
Et le motif indique qu'il faut au moins 8 caractères
Et aucun compte n'est créé pour Julien
Quand il envoie la même inscription avec le mot de passe "Sentier8"
Alors son compte est créé

# Réinitialisation
Quand Sarah choisit "Court-7" avec un lien valable
Alors la réinitialisation est refusée
Et le motif indique qu'il faut au moins 8 caractères
Et une connexion avec "Mafate-2025" est acceptée
Quand Sarah choisit "Sentier8" avec un nouveau lien valable
Alors la réinitialisation est acceptée
```

## Données

| Élément | Valeur |
|---|---:|
| Mot de passe trop court | `Court-7` (7 caractères) |
| Mot de passe à la limite | `Sentier8` (8 caractères) |
| Inscription de Julien | `julien@exemple.re`, attestation et CGU cochées, consentement accordé, 1. trail, 2. pêche |
| Compte de Sarah | `sarah@exemple.re`, mot de passe `Mafate-2025` |
| Longueur minimale | 8 caractères |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Longueur de `Court-7` | 7 : refusé | 5 lettres + 1 tiret + 1 chiffre = 7 < 8 |
| Longueur de `Sentier8` | 8 : accepté | 7 lettres + 1 chiffre = 8 ≥ 8 |
| Comptes de Julien après chaque essai | 0, puis 1 | refus, puis 0 + 1 compte créé |
| Mot de passe de Sarah après le refus | `Mafate-2025` accepté | son mot de passe n'a pas changé |
| Réinitialisation de Sarah avec `Sentier8` | acceptée | 8 ≥ 8 et le nouveau lien est valable |

## Ce que ce cas ne vérifie pas

- le changement de mot de passe depuis le profil, couvert par `CASE-AUTH-57` ;
- la validité du lien après un refus, couverte par `CASE-AUTH-64` ;
- l'absence du mot de passe refusé dans la réponse et les journaux, couverte par `CASE-AUTH-25` ;
- des règles sur les majuscules, les chiffres ou les symboles, que la spec ne demande pas ;
- le comptage des espaces, des lettres accentuées et des émojis, que la spec ne définit pas ;
- la formulation exacte du message affiché.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_24_mot_de_passe_trop_court_refuse`
**Fichier :** server/tests/tests-integration/auth/case-auth-24.test.ts

## Revue du test automatisé

- [ ] Le test essaie 7, puis 8 caractères à l'inscription et à la réinitialisation.
- [ ] Dans chaque essai refusé, seul le mot de passe n'est pas valide.
- [ ] Le test vérifie que le motif indique la longueur minimale de 8 caractères.
- [ ] Le test vérifie que le mot de passe de Sarah n'a pas changé avant l'essai avec 8 caractères.
- [ ] Le test utilise un nouveau lien pour le second essai de Sarah.
- [ ] Le test échoue si le contrôle de longueur est volontairement supprimé de l'un des deux parcours.
- [ ] Le test échoue si le code refuse volontairement les mots de passe de 8 caractères.
- [ ] Le nom du test contient `CASE_AUTH_24`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
