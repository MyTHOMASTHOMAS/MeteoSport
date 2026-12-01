# CASE-AUTH-50 — Identifiant non modifiable par l'utilisateur connecté

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** `AC-10`
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

L'identifiant choisi à l'inscription n'est pas modifiable en v1, par
décision de l'équipe. Comme il sert aussi d'adresse pour la réinitialisation, le
changer sans contrôle pourrait faire perdre l'accès au compte ou le donner à une
autre personne.

## Cas

```gherkin
Étant donné un utilisateur connecté avec l'identifiant "julien@exemple.re"
Quand on examine les fonctions du serveur accessibles à un utilisateur connecté
Alors aucune ne sert à modifier l'identifiant
Quand il ajoute l'identifiant "nouveau@exemple.re" à chaque demande qui modifie ses données
Alors son identifiant enregistré reste "julien@exemple.re" après chaque demande
Et aucun compte n'a l'identifiant "nouveau@exemple.re"
```

## Données

| Élément | Valeur |
|---|---:|
| Identifiant du compte | `julien@exemple.re` |
| Identifiant ajouté aux demandes | `nouveau@exemple.re` |
| Situation de départ | consentement refusé, classement 1. trail, 2. pêche, mot de passe `Sentier-2026` |
| Demande 1 : consentement | accordé |
| Demande 2 : profil | VMA de 14 km/h |
| Demande 3 : classement | 1. pêche, 2. trail |
| Demande 4 : mot de passe | actuel `Sentier-2026`, nouveau `Lagon-2027` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fonctions qui modifient l'identifiant | 0 | aucune fonction prévue en v1 |
| Identifiant après chaque demande | `julien@exemple.re` | l'ajout est sans effet, que la demande soit acceptée ou refusée |
| Comptes avec `nouveau@exemple.re` | 0 | aucun compte créé ni modifié avec cette adresse |
| Nombre total de comptes | 1 | 1 + 0 |

## Ce que ce cas ne vérifie pas

- l'affichage de l'identifiant en lecture seule dans le compte (cas limite 8) : ce test serveur ne peut pas le voir, voir `P-13` dans le [sommaire](./sommaire.md) ;
- l'accès au compte d'un autre utilisateur, couvert par `CASE-AUTH-39` ;
- la suppression du compte pour changer d'adresse, couverte par `CASE-AUTH-45` et `CASE-AUTH-67`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_50_identifiant_non_modifiable`
**Fichier :** server/tests/tests-integration/auth/case-auth-50.test.ts

## Revue du test automatisé

- [ ] Le test parcourt le registre des routes, sans recopier leur liste.
- [ ] Le test ajoute `nouveau@exemple.re` aux quatre demandes : consentement, profil, classement et mot de passe.
- [ ] Sans cet ajout, chaque demande serait valide ; avant chacune, le test rétablit la situation qu'elle demande (consentement accordé pour le profil).
- [ ] Le test vérifie l'identifiant enregistré après chaque demande, qu'elle soit acceptée ou refusée.
- [ ] Le test échoue si la mise à jour de l'identifiant est volontairement ajoutée à l'une de ces demandes.
- [ ] Le nom du test contient `CASE_AUTH_50`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
