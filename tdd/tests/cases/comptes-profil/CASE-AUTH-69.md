# CASE-AUTH-69 — Sessions conservées après un changement de mot de passe

**Spécification :** `SPEC-AUTH-11`
**Critère d'acceptation :** aucun AC dédié ; scénario « Changement réussi » et décision du 26/11/2026 (« Ce qui n'est pas défini »)
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Après un changement de mot de passe, l'utilisateur reste connecté sur
l'appareil utilisé, et ses autres sessions restent ouvertes. L'équipe a validé ce
choix pour les autres appareils. Si cette règle casse, l'utilisateur est déconnecté
sans que ce soit prévu.

## Cas

```gherkin
Étant donné "julien@exemple.re", avec une VMA de 17,3 km/h
Et Julien connecté sur les appareils A et B, avec deux sessions différentes
Et son profil consulté sur A et sur B
Quand il change "Sentier-2026" pour "Lagon-2027" depuis A
Alors le changement est accepté
Et A peut encore consulter son profil sans nouvelle connexion
Et B peut encore consulter son profil sans nouvelle connexion
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re`, VMA de 17,3 km/h |
| Ancien mot de passe | `Sentier-2026` (12 caractères) |
| Nouveau mot de passe | `Lagon-2027` (10 caractères) |
| Appareil A | session utilisée pour le changement |
| Appareil B | autre session, ouverte avant le changement |
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion), fixe |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Sessions ouvertes avant le changement | 2 | 1 sur A + 1 sur B |
| Sessions ouvertes après le changement | 2 | 2 − 0 |
| Consultations du profil | 4 sur 4 acceptées | 2 appareils × (1 avant + 1 après) |
| VMA lue à chaque consultation | 17,3 km/h | les deux sessions donnent toujours accès au compte de Julien |

## Ce que ce cas ne vérifie pas

- les mots de passe acceptés pour une nouvelle connexion, couverts par `CASE-AUTH-55` ;
- les sessions pendant un blocage, couvertes par `CASE-AUTH-53` ;
- les sessions après une réinitialisation : elles restent ouvertes selon une hypothèse de l'équipe, volontairement sans critère dans la spec ;
- l'expiration normale des sessions, couverte par `CASE-AUTH-14` ;
- l'affichage dans l'interface après le changement.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_69_sessions_conservees_apres_changement`
**Fichier :** server/tests/tests-integration/auth/case-auth-69.test.ts

## Revue du test automatisé

- [ ] A et B utilisent deux sessions différentes, ouvertes avant le changement.
- [ ] Le test vérifie l'accès au profil sur A et B avant le changement.
- [ ] Le test vérifie que le changement est accepté avant de consulter de nouveau le profil.
- [ ] Le test vérifie la VMA sur A et B sans les reconnecter ; si le serveur renouvelle le cookie de A, le client l'utilise.
- [ ] Le test échoue si le changement ferme volontairement la session de A.
- [ ] Le test échoue si le changement ferme volontairement la session de B.
- [ ] Le nom du test contient `CASE_AUTH_69`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
