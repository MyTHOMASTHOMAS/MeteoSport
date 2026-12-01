# CASE-AUTH-15 — Après réinitialisation, seul le nouveau mot de passe est accepté

**Spécification :** `SPEC-AUTH-03`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un utilisateur qui a oublié son mot de passe retrouve l'accès à son
compte, et son ancien mot de passe cesse d'être valable (`REQ-015`). Si cette règle
casse, il reste bloqué hors de son compte, ou une personne qui connaît l'ancien
mot de passe peut encore s'y connecter.

## Cas

```gherkin
Étant donné un compte non bloqué "julien@exemple.re" avec le mot de passe "Sentier-2026"
Quand une réinitialisation est demandée pour "julien@exemple.re"
Alors un seul courriel contenant un lien est envoyé à "julien@exemple.re"
Quand l'utilisateur choisit le mot de passe "Lagon-2027" avec ce lien
Alors la réinitialisation est acceptée
Et une connexion avec "Sentier-2026" est refusée
Et une connexion avec "Lagon-2027" est acceptée
```

## Données

| Élément | Valeur |
|---|---:|
| Identifiant | `julien@exemple.re` |
| Ancien mot de passe | `Sentier-2026` (12 caractères) |
| Nouveau mot de passe | `Lagon-2027` (10 caractères) |
| Échecs de connexion avant l'essai | 0 |
| Durée de validité du lien, lue dans les paramètres | 30 minutes (valeur proposée, à valider à la recette) |
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion), fixe |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Courriels envoyés à `julien@exemple.re` | 1 | 1 demande × 1 lien |
| Âge du lien à son utilisation | 0 minute | horloge fixe : 0 < 30, le lien est valable |
| Connexion avec `Sentier-2026` | refusée | l'ancien mot de passe a été remplacé |
| Connexion avec `Lagon-2027` | acceptée | 1 échec < 5 : le compte n'est pas bloqué |

## Ce que ce cas ne vérifie pas

- une adresse inconnue, couverte par `CASE-AUTH-16` ;
- un lien expiré, déjà utilisé ou remplacé, couvert par `CASE-AUTH-17` et `CASE-AUTH-18` ;
- la levée du blocage, couverte par `CASE-AUTH-19` ;
- la conservation non réversible du mot de passe, couverte par `CASE-AUTH-20` ;
- les sessions déjà ouvertes : elles restent actives selon une hypothèse de l'équipe, volontairement sans critère dans la spec ;
- une adresse saisie avec d'autres majuscules, que la spec ne définit pas : voir `P-11` dans le [sommaire](./sommaire.md).

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_15_reinitialisation_seul_nouveau_mot_de_passe_accepte`
**Fichier :** server/tests/tests-integration/auth/case-auth-15.test.ts

## Revue du test automatisé

- [ ] Le test récupère le lien dans le courriel envoyé, et pas dans la base ou la réponse.
- [ ] Le test vérifie que le seul courriel envoyé est adressé à `julien@exemple.re`.
- [ ] Le test essaie l'ancien mot de passe, puis le nouveau, depuis deux clients sans session.
- [ ] Le test échoue si l'ancien mot de passe reste volontairement valable.
- [ ] Le test échoue si l'enregistrement du nouveau mot de passe est volontairement supprimé du code.
- [ ] Le nom du test contient `CASE_AUTH_15`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
