# CASE-AUTH-01 — Inscription complète : compte créé et utilisateur connecté

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Un visiteur qui remplit toutes les étapes obtient un compte et est connecté
aussitôt. Si cette règle casse, plus personne ne peut entrer dans l'application,
puisque toute utilisation exige un compte (`R-16`).

## Cas

```gherkin
Étant donné un visiteur sans session et aucun compte enregistré
Quand il envoie une inscription complète avec l'identifiant "julien@exemple.re"
Et le mot de passe "Sentier-2026"
Et l'attestation « 15 ans ou plus » et l'acceptation des CGU cochées
Et le consentement aux données de forme accordé
Et le classement 1. trail, 2. pêche
Alors un seul compte existe, avec l'identifiant "julien@exemple.re"
Et le visiteur est connecté à ce compte sans passer par l'écran de connexion
Et un second appareil sans session n'est pas connecté
```

## Données

| Élément | Valeur |
|---|---:|
| Identifiant | `julien@exemple.re` |
| Mot de passe | `Sentier-2026` (12 caractères) |
| Attestation « 15 ans ou plus » | cochée |
| Acceptation des CGU | cochée |
| Consentement aux données de forme | accordé |
| Classement des sports | 1. trail, 2. pêche |
| Comptes avant l'inscription | 0 |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Comptes après l'inscription | 1 | 0 + 1 compte créé |
| État de session du visiteur | connecté à `julien@exemple.re` | connexion comprise dans l'inscription (`AC-1`) |
| État de session du second appareil | non connecté | la session n'est ouverte que sur l'appareil de l'inscription |

## Ce que ce cas ne vérifie pas

- les données enregistrées avec le compte, couvertes par `CASE-AUTH-06` ;
- l'enregistrement et la modification du classement, couverts par `CASE-AUTH-37` ;
- la conservation non réversible du mot de passe, couverte par `CASE-AUTH-20` ;
- l'affichage du profil facultatif après l'inscription (scénario nominal), qui n'est porté par aucun critère : voir `P-10` dans le [sommaire](./sommaire.md).

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_01_inscription_complete_compte_cree_et_connecte`
**Fichier :** server/tests/tests-integration/auth/case-auth-01.test.ts

## Revue du test automatisé

- [ ] Le test envoie les six éléments de l'inscription en une seule demande.
- [ ] Le test vérifie qu'il existe exactement un compte.
- [ ] Le test vérifie la connexion sans appeler la fonction de connexion.
- [ ] Le test utilise un second client, sans session, qui n'est pas connecté.
- [ ] Le test échoue si l'ouverture de session après l'inscription est volontairement supprimée du code.
- [ ] Le nom du test contient `CASE_AUTH_01`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
