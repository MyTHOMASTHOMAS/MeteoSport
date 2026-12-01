# CASE-AUTH-09 — Identifiants corrects : accès à l'application

**Spécification :** `SPEC-AUTH-02`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Un utilisateur inscrit qui saisit son identifiant et son mot de passe
accède à l'application (`REQ-015`). Si cette règle casse, il ne peut plus utiliser
aucune fonction, puisque toutes exigent un compte authentifié (`R-16`).

## Cas

```gherkin
Étant donné un compte non bloqué "julien@exemple.re" avec le mot de passe "Sentier-2026"
Et un appareil sans session
Quand l'utilisateur se connecte avec cet identifiant et ce mot de passe
Alors il est connecté à son compte sur cet appareil
Et il peut consulter son propre profil
```

## Données

| Élément | Valeur |
|---|---:|
| Identifiant | `julien@exemple.re` |
| Mot de passe | `Sentier-2026` (12 caractères) |
| Échecs de connexion avant l'essai | 0 |
| État de session avant l'essai | non connecté |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| État de session après l'essai | connecté à `julien@exemple.re` | l'identifiant et le mot de passe sont ceux du compte |
| Consultation de son profil | acceptée | la session ouverte donne accès à l'application |

## Ce que ce cas ne vérifie pas

- les refus de connexion, couverts par `CASE-AUTH-10` et `CASE-AUTH-26` ;
- la remise à zéro du compteur d'échecs, couverte par `CASE-AUTH-22` ;
- les valeurs du profil et du classement sur plusieurs appareils, couvertes par `CASE-AUTH-13` ;
- un identifiant saisi avec d'autres majuscules, que la spec ne définit pas : voir `P-11` dans le [sommaire](./sommaire.md) ;
- le retour à la page demandée avant la connexion, volontairement sans critère dans la spec.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_09_identifiants_corrects_acces_application`
**Fichier :** server/tests/tests-integration/auth/case-auth-09.test.ts

## Revue du test automatisé

- [ ] Le test crée le compte avant l'essai, puis utilise un client sans session.
- [ ] Le test vérifie que ce client n'est pas connecté avant l'essai.
- [ ] Le test vérifie que la session ouverte est celle de `julien@exemple.re`.
- [ ] Le test consulte le profil avec la session obtenue, sans la créer directement en base.
- [ ] Le test échoue si l'ouverture de session est volontairement supprimée de la connexion.
- [ ] Le nom du test contient `CASE_AUTH_09`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
