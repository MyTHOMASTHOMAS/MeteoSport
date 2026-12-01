# CASE-AUTH-17 — Lien de réinitialisation expiré ou déjà utilisé : refusé

**Spécification :** `SPEC-AUTH-03`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un lien de réinitialisation ne sert qu'une fois et pendant une durée
limitée. Si cette règle casse, une personne qui retrouve un ancien courriel peut
prendre le contrôle du compte. Ces limites sont des mesures de sécurité de
l'équipe en appui de `REQ-114`.

## Cas

```gherkin
Étant donné une durée de validité du lien fixée à 30 minutes par les paramètres du test
Et "julien@exemple.re" avec le mot de passe "Sentier-2026"
Et "sarah@exemple.re" avec le mot de passe "Mafate-2025"
Et un lien demandé pour chaque compte le 15/01/2027 à 10h00
Quand Sarah choisit "Lagon-2027" avec son lien à 10h29
Alors la réinitialisation est acceptée
Quand elle réutilise ce lien à 10h29 pour choisir "Volcan-2028"
Alors la réinitialisation est refusée
Et le mot de passe de Sarah reste "Lagon-2027"
Quand Julien choisit "Volcan-2028" avec son lien à 10h31
Alors la réinitialisation est refusée
Et le message l'invite à refaire une demande
Et le mot de passe de Julien reste "Sentier-2026"
```

## Données

| Élément | Valeur |
|---|---:|
| Durée de validité du lien, lue dans les paramètres | 30 minutes (valeur proposée, à valider à la recette) |
| Création des deux liens | 15/01/2027 à 10h00 (La Réunion) |
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Compte de Sarah | `sarah@exemple.re`, mot de passe `Mafate-2025` |
| Mot de passe choisi avec le lien valable | `Lagon-2027` (10 caractères) |
| Mot de passe des deux essais refusés | `Volcan-2028` (11 caractères) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Âge du lien de Sarah, premier essai | 29 minutes : accepté | 30 − 1, jamais utilisé |
| Âge du lien de Sarah, second essai | 29 minutes : refusé | pas expiré, mais déjà utilisé 1 fois |
| Âge du lien de Julien | 31 minutes : refusé | 30 + 1, jamais utilisé |
| Connexions de Sarah | `Lagon-2027` acceptée, `Volcan-2028` et `Mafate-2025` refusées | seul le premier essai change son mot de passe |
| Connexions de Julien | `Sentier-2026` acceptée, `Volcan-2028` refusée | son mot de passe n'a pas changé |

## Ce que ce cas ne vérifie pas

- un lien remplacé par une demande plus récente, couvert par `CASE-AUTH-18` ;
- un lien annulé par un changement de mot de passe, couvert par `CASE-AUTH-58` ;
- un lien encore valable après le refus d'un mot de passe, couvert par `CASE-AUTH-64` ;
- l'instant exact de 30 minutes, que la spec ne définit pas ;
- la durée de validité retenue pour l'application, à valider à la recette ;
- la formulation exacte des messages affichés.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_17_lien_expire_ou_deja_utilise_refuse`
**Fichier :** server/tests/tests-integration/auth/case-auth-17.test.ts

## Revue du test automatisé

- [ ] Le test récupère les deux liens dans les courriels envoyés.
- [ ] Le test fixe la durée dans les paramètres et calcule les instants à partir de cette valeur.
- [ ] Le test avance l'horloge injectée, sans attente réelle et sans modifier le lien en base.
- [ ] Le test réutilise le lien de Sarah avant son expiration.
- [ ] Le lien de Julien n'a jamais été utilisé avant l'essai à 10h31.
- [ ] Les mots de passe choisis dans les essais refusés sont conformes : seul le lien explique le refus.
- [ ] Le test vérifie par des connexions les mots de passe acceptés et refusés pour les deux comptes.
- [ ] Le test échoue si le contrôle de l'expiration est volontairement supprimé.
- [ ] Le test échoue si le lien reste volontairement valable après sa première utilisation.
- [ ] Le nom du test contient `CASE_AUTH_17`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
