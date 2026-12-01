# CASE-AUTH-72 — Ordre des sports envoyé seulement après confirmation

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** `AC-8` ; cas limite 4
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

L'ordre des sports affiché par défaut n'est pas un choix de l'utilisateur
(`REQ-017`). Il doit donc le confirmer avant de créer son compte. Si cette règle
casse, le comparateur peut départager deux activités avec un ordre qu'il n'a pas
choisi.

## Cas

```gherkin
Étant donné un visiteur à la dernière étape d'une inscription valide sur tous les autres points
Et l'ordre affiché par défaut est 1. trail, 2. pêche
Quand il essaie de créer son compte sans confirmer cet ordre
Alors aucune demande d'inscription n'est envoyée
Et un message l'invite à classer les deux sports
Quand il confirme cet ordre, puis le change pour 1. pêche, 2. trail
Alors l'ordre n'est plus confirmé
Quand il essaie de créer son compte
Alors aucune demande d'inscription n'est envoyée
Quand il confirme le nouvel ordre et crée son compte
Alors une seule demande d'inscription est envoyée, avec l'ordre 1. pêche, 2. trail

# Ordre affiché par défaut
Étant donné un nouveau visiteur à la même étape
Quand il confirme l'ordre 1. trail, 2. pêche sans le modifier et crée son compte
Alors une seule demande d'inscription est envoyée, avec cet ordre
```

## Données

| Élément | Valeur |
|---|---:|
| Autres informations de l'inscription | valides et complètes |
| Ordre affiché par défaut | 1. trail, 2. pêche |
| Nouvel ordre du premier visiteur | 1. pêche, 2. trail |
| Confirmation | case « Je confirme cet ordre » (maquette React), non cochée au départ |
| Réponse du serveur | simulée : inscription acceptée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Demandes du premier visiteur sans confirmation valide | 0 sur 2 essais | au départ, puis après le changement d'ordre |
| Demandes du premier visiteur après confirmation | 1 | 0 + 1, avec 1. pêche, 2. trail |
| Demandes du second visiteur après confirmation | 1 | 0 + 1, avec 1. trail, 2. pêche |

## Ce que ce cas ne vérifie pas

- le refus d'un classement absent ou incomplet par le serveur, couvert par `CASE-AUTH-08` ;
- deux sports au même rang, couverts par `CASE-AUTH-38` ;
- l'enregistrement et la modification du classement, couverts par `CASE-AUTH-37` ;
- la confirmation lors d'une modification dans le profil, que la spec ne demande pas ;
- la formulation exacte du message.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_72_ordre_des_sports_envoye_apres_confirmation`
**Fichier :** web/tests/tests-composants/auth/case-auth-72.test.tsx

## Revue du test automatisé

- [ ] Le test remplit tous les autres champs avec des valeurs valides.
- [ ] Le test utilise le formulaire, sans modifier directement son état.
- [ ] Le test vérifie qu'aucune demande n'est envoyée après chacun des deux essais sans confirmation valide.
- [ ] Le test vérifie le message qui invite à classer les deux sports.
- [ ] Le test change l'ordre après une première confirmation et vérifie qu'il faut le confirmer de nouveau.
- [ ] Le test vérifie l'ordre envoyé dans les deux inscriptions acceptées.
- [ ] Le test échoue si l'ordre affiché par défaut est volontairement envoyé sans confirmation.
- [ ] Le test échoue si un changement d'ordre garde volontairement l'ancienne confirmation.
- [ ] Le nom du test contient `CASE_AUTH_72`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
