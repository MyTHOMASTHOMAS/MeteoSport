# CASE-AUTH-18 — Plusieurs demandes : seul le dernier lien est valable

**Spécification :** `SPEC-AUTH-03`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Chaque nouvelle demande remplace le lien précédent du compte. Si cette
règle casse, plusieurs liens permettent en même temps de prendre le contrôle du
compte, y compris ceux d'anciens courriels. Cette règle est une mesure de sécurité
de l'équipe en appui de `REQ-114`.

## Cas

```gherkin
Étant donné une durée de validité du lien fixée à 30 minutes par les paramètres du test
Et "julien@exemple.re" avec le mot de passe "Sentier-2026"
Et un premier lien demandé le 15/01/2027 à 10h00
Et un second lien demandé le même jour à 10h05
Quand il choisit "Volcan-2028" avec le premier lien à 10h10
Alors la réinitialisation est refusée
Quand il choisit "Lagon-2027" avec le second lien à 10h10
Alors la réinitialisation est acceptée
Et une connexion avec "Volcan-2028" est refusée
Et une connexion avec "Lagon-2027" est acceptée
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Durée de validité du lien, lue dans les paramètres | 30 minutes (valeur proposée, à valider à la recette) |
| Création des liens | 15/01/2027 à 10h00, puis 10h05 (La Réunion) |
| Essai des deux liens | 15/01/2027 à 10h10 : le premier lien, puis le second |
| Mot de passe choisi avec le premier lien | `Volcan-2028` (11 caractères) |
| Mot de passe choisi avec le second lien | `Lagon-2027` (10 caractères) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Liens reçus | 2 liens différents | 2 demandes × 1 lien |
| Âge du premier lien | 10 minutes : refusé | 10h10 − 10h00 = 10 < 30 : pas expiré, mais remplacé |
| Âge du second lien | 5 minutes : accepté | 10h10 − 10h05 = 5 < 30 : dernier lien émis |
| Connexion avec `Volcan-2028` | refusée | le premier lien n'a pas changé le mot de passe |
| Connexion avec `Lagon-2027` | acceptée | le second lien a changé le mot de passe |

## Ce que ce cas ne vérifie pas

- un lien expiré ou déjà utilisé, couvert par `CASE-AUTH-17` ;
- un lien annulé par un changement de mot de passe, couvert par `CASE-AUTH-58` ;
- deux demandes simultanées, dont la spec ne définit pas l'ordre ;
- une limite du nombre de demandes, que la spec ne demande pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_18_seul_dernier_lien_emis_valable`
**Fichier :** server/tests/tests-integration/auth/case-auth-18.test.ts

## Revue du test automatisé

- [ ] Le test récupère les deux liens dans les courriels et vérifie qu'ils sont différents.
- [ ] Le test essaie le premier lien avant d'utiliser le second.
- [ ] Aucun des deux liens n'est expiré ni déjà utilisé au moment de son essai.
- [ ] Les deux mots de passe choisis sont conformes.
- [ ] Le test vérifie par des connexions que seul `Lagon-2027` est accepté parmi les deux mots de passe choisis.
- [ ] Le test échoue si le premier lien reste volontairement valable après la seconde demande.
- [ ] Le nom du test contient `CASE_AUTH_18`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
