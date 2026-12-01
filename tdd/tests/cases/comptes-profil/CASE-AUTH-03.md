# CASE-AUTH-03 — Attestation d'âge non cochée : aucun compte créé

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

L'inscription est réservée aux personnes de 15 ans ou plus (`REQ-015`),
ce que le visiteur atteste en cochant une case. Si cette règle casse, un compte
peut être créé sans cette attestation et des données peuvent être conservées à tort.

## Cas

```gherkin
Étant donné un visiteur sans session et aucun compte enregistré
Et une inscription valide sur tous les autres points
Quand il l'envoie avec l'attestation « 15 ans ou plus » <attestation>
Alors l'inscription est refusée
Et le motif indique la limite d'âge de 15 ans
Et aucun compte n'est créé
Et aucune donnée de la demande n'est conservée
Et le visiteur n'est pas connecté

Exemples :
  | attestation |
  | non cochée  |
  | absente     |
```

## Données

| Élément | Valeur |
|---|---:|
| Identifiant | `julien@exemple.re` |
| Mot de passe | `Sentier-2026` (12 caractères) |
| Attestation « 15 ans ou plus » | non cochée, puis absente de la demande |
| Acceptation des CGU | cochée |
| Consentement aux données de forme | accordé |
| Classement des sports | 1. trail, 2. pêche |
| Comptes avant chaque essai | 0 |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Comptes après chaque essai | 0 | 0 + 0 : l'inscription est refusée |
| Consentements et classements enregistrés | 0 | aucune donnée n'est conservée (cas limite 1) |
| Motif du refus | vise la limite d'âge de 15 ans | c'est le seul élément non valide de la demande |
| État de session du visiteur | non connecté | aucun compte auquel se connecter |

## Ce que ce cas ne vérifie pas

- l'âge saisi dans le profil, distinct de l'attestation, couvert par `CASE-AUTH-34` ;
- l'enregistrement de l'attestation, couvert par `CASE-AUTH-06` ;
- l'âge réel du visiteur : l'attestation est déclarative (hypothèse à confirmer avec le client) ;
- la formulation exacte du message affiché.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_03_attestation_age_absente_inscription_refusee`
**Fichier :** server/tests/tests-integration/auth/case-auth-03.test.ts

## Revue du test automatisé

- [ ] Le test essaie l'attestation non cochée, puis absente.
- [ ] Dans chaque essai, seule l'attestation n'est pas valide.
- [ ] Le test n'envoie aucun âge : l'attestation est indépendante du profil.
- [ ] Le test vérifie qu'il ne reste ni compte, ni consentement, ni classement, et que le visiteur n'est pas connecté.
- [ ] Le test échoue si le contrôle de l'attestation est volontairement supprimé du code.
- [ ] Le nom du test contient `CASE_AUTH_03`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
