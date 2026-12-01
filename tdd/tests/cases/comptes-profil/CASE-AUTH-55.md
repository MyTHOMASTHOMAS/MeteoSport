# CASE-AUTH-55 — Après un changement, seul le nouveau mot de passe est accepté

**Spécification :** `SPEC-AUTH-11`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un utilisateur connecté peut remplacer son mot de passe, par exemple s'il
pense qu'une autre personne le connaît. Cette fonction est une extension de
l'équipe. Si cette règle casse, l'ancien mot de passe permet encore de se connecter,
ou l'utilisateur ne peut plus se connecter avec le nouveau.

## Cas

```gherkin
Étant donné "julien@exemple.re", connecté sur l'appareil A et non bloqué
Et son mot de passe actuel "Sentier-2026"
Quand il change ce mot de passe pour "Lagon-2027" depuis son profil
Alors le changement est accepté
Et une connexion avec "Sentier-2026" est refusée sur l'appareil B
Et une connexion avec "Lagon-2027" est acceptée sur l'appareil C
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Nouveau mot de passe | `Lagon-2027` (10 caractères) |
| Échecs avant le changement | 0 |
| Appareils B et C | sans session avant leur essai |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Changement | accepté | mot de passe actuel correct et 10 ≥ 8 caractères |
| Connexion avec `Sentier-2026` | refusée | ce mot de passe a été remplacé |
| Connexion avec `Lagon-2027` | acceptée | 1 échec < 5 : le compte n'est pas bloqué |

## Ce que ce cas ne vérifie pas

- un mot de passe actuel incorrect, couvert par `CASE-AUTH-56` ;
- un nouveau mot de passe non conforme ou identique, couvert par `CASE-AUTH-57` et `CASE-AUTH-68` ;
- les sessions après un changement, couvertes par `CASE-AUTH-69` ;
- la conservation du mot de passe, couverte par `CASE-AUTH-20` ;
- la remise à zéro du compteur d'échecs, couverte par `CASE-AUTH-22`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_55_changement_seul_nouveau_mot_de_passe_accepte`
**Fichier :** server/tests/tests-integration/auth/case-auth-55.test.ts

## Revue du test automatisé

- [ ] Le test change le mot de passe avec la fonction de l'application, depuis une session ouverte.
- [ ] Le test essaie l'ancien mot de passe, puis le nouveau, depuis deux clients sans session.
- [ ] Le test vérifie l'état de session de chaque client après son essai.
- [ ] Le test échoue si l'ancien mot de passe reste volontairement valable.
- [ ] Le test échoue si l'enregistrement du nouveau mot de passe est volontairement supprimé du code.
- [ ] Le nom du test contient `CASE_AUTH_55`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
