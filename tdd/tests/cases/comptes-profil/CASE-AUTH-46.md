# CASE-AUTH-46 — Anciens identifiants refusés après la suppression

**Spécification :** `SPEC-AUTH-10`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Un compte supprimé ne doit plus permettre de se connecter (`REQ-019`). Si
cette règle casse, l'utilisateur ou une personne qui connaît son mot de passe peut
encore entrer dans l'application.

## Cas

```gherkin
Étant donné "julien@exemple.re" avec le mot de passe "Sentier-2026"
Et "sarah@exemple.re" avec le mot de passe "Mafate-2025"
Et Julien connecté avec ses identifiants sur l'appareil A
Quand il confirme la suppression de son compte sur A
Et qu'une connexion est tentée avec ses anciens identifiants sur l'appareil B
Alors elle est refusée et B n'est pas connecté
Quand Sarah se connecte avec ses identifiants sur l'appareil C
Alors sa connexion est acceptée
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026` |
| Compte de Sarah | `sarah@exemple.re`, mot de passe `Mafate-2025` |
| Appareil A | connexion de Julien, puis suppression de son compte |
| Appareils B et C | sans session avant leur essai |
| Échecs de connexion avant la suppression | 0 pour chaque compte |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Connexion de Julien avant la suppression | acceptée | le compte existe et les identifiants sont corrects |
| Connexion de Julien après la suppression | refusée | 0 compte avec cet identifiant |
| État de session de B | non connecté | la connexion est refusée |
| Connexion de Sarah | acceptée | son compte existe toujours |

## Ce que ce cas ne vérifie pas

- le message neutre commun à tous les refus, couvert par `CASE-AUTH-26` ;
- l'effacement des données du compte, couvert par `CASE-AUTH-45` ;
- les sessions déjà ouvertes, couvertes par `CASE-AUTH-48` ;
- une nouvelle inscription avec cet identifiant, couverte par `CASE-AUTH-67`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_46_anciens_identifiants_refuses_apres_suppression`
**Fichier :** server/tests/tests-integration/auth/case-auth-46.test.ts

## Revue du test automatisé

- [ ] Le test connecte Julien avec ces identifiants avant la suppression : ils sont donc corrects.
- [ ] Le compte n'a aucun échec et n'est pas bloqué : seule la suppression explique le refus.
- [ ] Le test supprime le compte avec la fonction de l'application.
- [ ] Après la suppression, le test utilise un nouveau client et vérifie qu'il n'est pas connecté.
- [ ] Le test vérifie que Sarah peut toujours se connecter.
- [ ] Le test échoue si une connexion avec un compte supprimé est volontairement acceptée.
- [ ] Le nom du test contient `CASE_AUTH_46`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
