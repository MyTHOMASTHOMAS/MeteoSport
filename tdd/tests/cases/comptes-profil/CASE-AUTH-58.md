# CASE-AUTH-58 — Lien de réinitialisation annulé par un changement

**Spécification :** `SPEC-AUTH-11`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Changer de mot de passe annule le lien de réinitialisation demandé avant.
Si cette règle casse, une personne qui a accès à un ancien courriel peut remplacer
le nouveau mot de passe et prendre le contrôle du compte. Le changement ne doit pas
annuler le lien d'une autre personne.

## Cas

```gherkin
Étant donné une durée de validité du lien fixée à 30 minutes par les paramètres du test
Et Julien connecté et non bloqué
Et un lien demandé pour Julien et un autre pour Sarah le 15/01/2027 à 10h00
Quand Julien change "Sentier-2026" pour "Lagon-2027" depuis son profil à 10h05
Alors le changement est accepté
Quand il choisit "Volcan-2028" avec son ancien lien à 10h10
Alors la réinitialisation est refusée
Et une connexion de Julien avec "Volcan-2028" est refusée
Et une connexion de Julien avec "Lagon-2027" est acceptée
Quand Sarah choisit "Cilaos-2029" avec son lien à 10h10
Alors la réinitialisation est acceptée
Et une connexion de Sarah avec "Cilaos-2029" est acceptée
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Compte de Sarah | `sarah@exemple.re`, mot de passe `Mafate-2025` |
| Durée de validité du lien, lue dans les paramètres | 30 minutes (valeur proposée, à valider à la recette) |
| Création des deux liens | 15/01/2027 à 10h00 (La Réunion) |
| Changement de Julien | 10h05, vers `Lagon-2027` (10 caractères) |
| Mot de passe demandé avec le lien de Julien | `Volcan-2028` (11 caractères) |
| Mot de passe choisi avec le lien de Sarah | `Cilaos-2029` (11 caractères) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Âge des deux liens à 10h10 | 10 minutes | 10h10 − 10h00 = 10 < 30 : aucun n'est expiré |
| Lien de Julien | refusé | son mot de passe a été changé à 10h05 |
| Lien de Sarah | accepté | son mot de passe n'a pas été changé avant |
| Mot de passe de Julien | `Lagon-2027` | le lien refusé ne change rien |
| Mot de passe de Sarah | `Cilaos-2029` | son lien est toujours valable |

## Ce que ce cas ne vérifie pas

- un lien expiré ou déjà utilisé, couvert par `CASE-AUTH-17` ;
- un lien remplacé par une demande plus récente, couvert par `CASE-AUTH-18` ;
- les mots de passe acceptés après un changement normal, couverts par `CASE-AUTH-55` ;
- l'effet d'un changement refusé sur le lien, que la spec ne définit pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_58_lien_anterieur_annule_par_changement`
**Fichier :** server/tests/tests-integration/auth/case-auth-58.test.ts

## Revue du test automatisé

- [ ] Le test récupère les deux liens dans les courriels envoyés.
- [ ] Aucun lien n'est expiré, remplacé ou déjà utilisé avant son essai à 10h10.
- [ ] Le test change le mot de passe de Julien avec la fonction du profil, sans modifier son lien en base.
- [ ] Les mots de passe demandés avec les deux liens sont conformes.
- [ ] Le test avance l'horloge injectée, sans attente réelle.
- [ ] Le test vérifie par des connexions les mots de passe acceptés et refusés.
- [ ] Le test échoue si l'annulation du lien est volontairement supprimée du changement.
- [ ] Le test échoue si le changement de Julien annule volontairement le lien de Sarah.
- [ ] Le nom du test contient `CASE_AUTH_58`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
