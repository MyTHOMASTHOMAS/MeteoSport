# CASE-AUTH-57 — Changement vers un mot de passe non conforme : refusé

**Spécification :** `SPEC-AUTH-11`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le changement de mot de passe respecte la même longueur minimale de
8 caractères que l'inscription et la réinitialisation. Si cette règle casse, un
utilisateur peut remplacer son mot de passe par un autre, trop facile à deviner.
Un mot de passe d'exactement 8 caractères doit être accepté.

## Cas

```gherkin
Étant donné "julien@exemple.re", connecté et non bloqué
Et son mot de passe "Sentier-2026"
Quand il demande de le remplacer par "Court-7", avec le bon mot de passe actuel
Alors le changement est refusé
Et le motif indique qu'il faut au moins 8 caractères
Et une connexion avec "Sentier-2026" est acceptée
Quand il demande de le remplacer par "Sentier8", avec le bon mot de passe actuel
Alors le changement est accepté
Et une connexion avec "Sentier8" est acceptée
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Mot de passe trop court | `Court-7` (7 caractères) |
| Mot de passe à la limite | `Sentier8` (8 caractères) |
| Longueur minimale | 8 caractères |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Longueur de `Court-7` | 7 : refusé | 5 lettres + 1 tiret + 1 chiffre = 7 < 8 |
| Mot de passe après le refus | `Sentier-2026` | le changement n'est pas enregistré |
| Longueur de `Sentier8` | 8 : accepté | 7 lettres + 1 chiffre = 8 ≥ 8 |
| Mot de passe à la fin | `Sentier8` | le second changement est enregistré |

## Ce que ce cas ne vérifie pas

- la même règle à l'inscription et à la réinitialisation, couverte par `CASE-AUTH-24` ;
- un mot de passe actuel incorrect, couvert par `CASE-AUTH-56` ;
- un nouveau mot de passe identique à l'actuel, couvert par `CASE-AUTH-68` ;
- des règles sur les majuscules, les chiffres ou les symboles, que la spec ne demande pas ;
- la formulation exacte du message.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_57_changement_mot_de_passe_trop_court_refuse`
**Fichier :** server/tests/tests-integration/auth/case-auth-57.test.ts

## Revue du test automatisé

- [ ] Les deux demandes contiennent le bon mot de passe actuel.
- [ ] Dans la première, seul le nouveau mot de passe n'est pas valide.
- [ ] Le test vérifie que le motif indique la longueur minimale de 8 caractères.
- [ ] Le test vérifie par une connexion que `Sentier-2026` fonctionne toujours avant le second essai.
- [ ] Le test vérifie par une connexion que `Sentier8` fonctionne après le changement.
- [ ] Le test échoue si le contrôle de longueur est volontairement supprimé du changement.
- [ ] Le test échoue si le code refuse volontairement un mot de passe de 8 caractères.
- [ ] Le nom du test contient `CASE_AUTH_57`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
