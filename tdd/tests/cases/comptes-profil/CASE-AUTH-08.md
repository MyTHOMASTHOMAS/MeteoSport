# CASE-AUTH-08 — Sports favoris non classés : aucun compte créé

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** `AC-8`
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Classer les deux sports favoris est obligatoire à l'inscription
(`REQ-017`). Si cette règle casse, des comptes n'ont pas de classement complet et
le comparateur ne peut plus départager deux activités équivalentes.

## Cas

```gherkin
Étant donné un visiteur sans session et aucun compte enregistré
Et une inscription valide sur tous les autres points
Quand il l'envoie avec le classement <classement>
Alors l'inscription est refusée
Et le motif invite à classer les deux sports
Et aucun compte n'est créé
Et le visiteur n'est pas connecté

Exemples :
  | classement         |
  | absent             |
  | 1. trail seulement |
  | 1. pêche seulement |
```

## Données

| Élément | Valeur |
|---|---:|
| Identifiant | `julien@exemple.re` |
| Mot de passe | `Sentier-2026` (12 caractères) |
| Attestation « 15 ans ou plus » | cochée |
| Acceptation des CGU | cochée |
| Consentement aux données de forme | accordé |
| Classement des sports | absent, puis trail seul, puis pêche seule |
| Comptes avant chaque essai | 0 |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Sports classés, par essai | 0, 1 et 1 sur 2 | les deux sports doivent être classés |
| Comptes après chaque essai | 0 | 0 + 0 : l'inscription est refusée |
| Motif du refus | vise le classement des deux sports | c'est le seul élément non valide de la demande |
| État de session du visiteur | non connecté | aucun compte auquel se connecter |

## Ce que ce cas ne vérifie pas

- deux sports au même rang, couverts par `CASE-AUTH-38` ;
- l'enregistrement d'un classement valide, couvert par `CASE-AUTH-37` ;
- l'utilisation du classement par le comparateur, couverte par `CASE-COMP-03` ;
- l'ordre affiché par défaut, qui ne doit pas être envoyé sans confirmation (`ECR-CPT-01`) : ce test serveur ne peut pas le voir, voir `P-12` dans le [sommaire](./sommaire.md) ;
- la formulation exacte du message affiché.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_08_classement_incomplet_aucun_compte`
**Fichier :** server/tests/tests-integration/auth/case-auth-08.test.ts

## Revue du test automatisé

- [ ] Le test essaie un classement absent, puis le trail seul, puis la pêche seule.
- [ ] Dans chaque essai, seul le classement n'est pas valide.
- [ ] Le test vérifie que le motif vise le classement.
- [ ] Le test vérifie qu'aucun compte n'existe et que le visiteur n'est pas connecté.
- [ ] Le test échoue si le contrôle du classement complet est volontairement supprimé du code.
- [ ] Le nom du test contient `CASE_AUTH_08`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
