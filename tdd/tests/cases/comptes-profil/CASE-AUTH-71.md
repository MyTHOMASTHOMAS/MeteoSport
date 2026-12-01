# CASE-AUTH-71 — Profil facultatif proposé après l'inscription

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** aucun AC dédié ; scénario « Inscription complète avec consentement »
**Type :** acceptation
**Niveau de risque :** faible

## Ce que ce cas protège

Après une inscription avec consentement, l'utilisateur peut remplir son
profil tout de suite, sans y être obligé (`REQ-016`). Si cette règle casse, il
risque de ne pas savoir qu'il peut personnaliser ses calculs, ou d'être bloqué s'il
ne veut pas donner ces informations.

## Cas

```gherkin
Étant donné un visiteur à la dernière étape d'une inscription valide
Et le consentement aux données de forme accordé
Quand il crée son compte et que le serveur accepte l'inscription
Alors le formulaire de profil facultatif s'affiche avec les quatre champs vides
Quand il choisit « Plus tard »
Alors il accède à l'application
Et aucune demande d'enregistrement du profil n'est envoyée
```

## Données

| Élément | Valeur |
|---|---:|
| Inscription | `julien@exemple.re`, valide, consentement accordé |
| Réponse du serveur | simulée : compte créé et utilisateur connecté |
| Champs du profil | âge, poids, taille et VMA |
| Action essayée | « Plus tard » (`ECR-CPT-04`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Champs affichés | 4 sur 4 | âge, poids, taille et VMA |
| Champs remplis à l'ouverture | 0 sur 4 | aucune donnée n'a été saisie |
| Demandes d'enregistrement du profil | 0 | « Plus tard » n'enregistre rien |
| Accès à l'application après « Plus tard » | accepté | le profil est facultatif |

## Ce que ce cas ne vérifie pas

- la création du compte et la connexion côté serveur, couvertes par `CASE-AUTH-01` ;
- l'écran affiché si le consentement est refusé, que ce scénario ne décrit pas ;
- la saisie et l'enregistrement du profil, couverts par `CASE-AUTH-33` ;
- la formulation exacte des textes.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_71_profil_facultatif_propose_apres_inscription`
**Fichier :** web/tests/tests-composants/auth/case-auth-71.test.tsx

## Revue du test automatisé

- [ ] Le test termine l'inscription dans l'interface, sans ouvrir directement l'écran du profil.
- [ ] Le test vérifie la présence des quatre champs et qu'ils sont vides.
- [ ] Le test choisit « Plus tard », puis vérifie que l'application s'affiche.
- [ ] Le test vérifie toutes les demandes envoyées après la création du compte.
- [ ] Le test échoue si le profil n'est volontairement plus proposé après l'inscription.
- [ ] Le test échoue si remplir le profil devient volontairement obligatoire.
- [ ] Le nom du test contient `CASE_AUTH_71`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
