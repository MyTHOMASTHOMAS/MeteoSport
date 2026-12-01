# CASE-AUTH-02 — CGU non acceptées : aucun compte créé

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

L'inscription n'aboutit qu'après acceptation des conditions d'utilisation
(`REQ-020`, `R-14`). Si cette règle casse, des personnes utilisent l'application
sans avoir accepté l'avertissement ni la clause de non-responsabilité.

## Cas

```gherkin
Étant donné un visiteur sans session et aucun compte enregistré
Et une inscription valide sur tous les autres points
Quand il l'envoie avec l'acceptation des CGU <acceptation>
Alors l'inscription est refusée
Et le motif indique que l'acceptation des CGU est obligatoire
Et aucun compte n'est créé
Et le visiteur n'est pas connecté

Exemples :
  | acceptation |
  | non cochée  |
  | absente     |
```

## Données

| Élément | Valeur |
|---|---:|
| Identifiant | `julien@exemple.re` |
| Mot de passe | `Sentier-2026` (12 caractères) |
| Attestation « 15 ans ou plus » | cochée |
| Acceptation des CGU | non cochée, puis absente de la demande |
| Consentement aux données de forme | accordé |
| Classement des sports | 1. trail, 2. pêche |
| Comptes avant chaque essai | 0 |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Comptes après chaque essai | 0 | 0 + 0 : l'inscription est refusée |
| Motif du refus | vise l'acceptation des CGU | c'est le seul élément non valide de la demande |
| État de session du visiteur | non connecté | aucun compte auquel se connecter |

## Ce que ce cas ne vérifie pas

- le contenu des CGU, couvert par `CASE-AUTH-07` ;
- la consultation des CGU pendant l'inscription, couverte par `CASE-AUTH-49` ;
- l'enregistrement de la date d'acceptation, couvert par `CASE-AUTH-06` ;
- la formulation exacte du message affiché.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_02_cgu_non_acceptees_aucun_compte`
**Fichier :** server/tests/tests-integration/auth/case-auth-02.test.ts

## Revue du test automatisé

- [ ] Le test essaie l'acceptation non cochée, puis absente.
- [ ] Dans chaque essai, seule l'acceptation des CGU n'est pas valide.
- [ ] Le test vérifie que le motif vise les CGU et pas un autre élément.
- [ ] Le test vérifie qu'aucun compte n'existe et que le visiteur n'est pas connecté.
- [ ] Le test échoue si le contrôle de l'acceptation des CGU est volontairement supprimé du code.
- [ ] Le nom du test contient `CASE_AUTH_02`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
