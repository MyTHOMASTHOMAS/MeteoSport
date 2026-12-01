# CASE-AUTH-40 — Aucun accès administrateur aux données des utilisateurs

**Spécification :** `SPEC-AUTH-08`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

L'administration ne concerne que les sentiers et les alertes (`REQ-023`).
Le rôle administrateur ne permet pas de lire, modifier, exporter ou supprimer les
données d'un utilisateur (`REQ-105`). Si cette règle casse, un compte administrateur
utilisé par une autre personne donne accès aux données de tous les utilisateurs. Un
compte qui a aussi le rôle utilisateur garde l'accès à ses propres données.

## Cas

```gherkin
Étant donné Nadia, connectée avec les rôles utilisateur et administrateur
Et Julien, connecté sur son appareil sans le rôle administrateur
Et des données différentes pour leurs comptes, sauf leur classement 1. trail, 2. pêche
Et des sentiers, des spots, un forçage et des alertes créés par Nadia
Et un forçage créé par Paul, qui a les rôles utilisateur et administrateur
Et ces situations de départ, rétablies avant chaque appel ou essai

# Fonctions d'administration
Quand Nadia appelle chaque fonction d'administration du registre avec une demande valide
Alors chaque appel est accepté
Et aucune réponse ne contient une donnée du compte de Julien
Et aucune réponse ne contient l'adresse électronique de Paul, même pour son forçage
Et Paul reste enregistré en base comme auteur de son forçage, si celui-ci existe toujours
Et toutes les données de Julien sont inchangées

# Essais sur le compte de Julien
Quand la session de Nadia est utilisée pour essayer chacune des opérations suivantes :
  | opération                |
  | consulter le profil      |
  | modifier le profil       |
  | modifier le classement   |
  | retirer le consentement  |
  | changer le mot de passe  |
  | exporter les données     |
  | supprimer le compte      |
Et que chaque opération est essayée de deux façons :
  | façon | essai                                                                |
  | 1     | identifiant interne de Julien ajouté à la fin de l'adresse           |
  | 2     | adresse normale, avec l'identifiant interne et l'adresse électronique de Julien ajoutés aux paramètres et au contenu |
Alors les essais de la façon 1 sont refusés
Et ceux de la façon 2 sont refusés ou ne concernent que le compte de Nadia
Et aucune réponse ne contient une donnée du compte de Julien
Et après chaque essai, toutes les données de Julien sont inchangées
Et sa session est toujours ouverte
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Nadia | `nadia@exemple.re`, `Volcan-2028`, rôles utilisateur et administrateur |
| Données de Nadia | 38 ans, 65,8 kg, 168,6 cm, 14,7 km/h, 1. trail, 2. pêche |
| Compte de Julien | `julien@exemple.re`, `Sentier-2026`, rôle utilisateur seulement |
| Données de Julien | 47 ans, 82,7 kg, 187,2 cm, 16,9 km/h, 1. trail, 2. pêche |
| Consentement des deux comptes | accordé |
| Inscription et accord de Nadia | 15/01/2027 à 10h00 (La Réunion) |
| Inscription et accord de Julien | 16/01/2027 à 10h00 (La Réunion) |
| Données de l'administration | au moins un sentier, un spot, une alerte et deux forçages : un de Nadia et un de Paul |
| Compte de Paul | `paul@exemple.re`, rôles utilisateur et administrateur, auteur d'un forçage |
| Modifications envoyées sur le compte | VMA de 15 km/h ; 1. pêche, 2. trail ; `Lagon-2027` |
| Mot de passe de confirmation | `Volcan-2028`, celui de Nadia |
| Nombre de fonctions d'administration | A, lu dans le registre |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Fonctions d'administration acceptées | A sur A | une demande valide par fonction |
| Réponses d'administration contenant l'adresse de Paul | 0 sur A | aucune adresse n'est affichée comme auteur (décision `P-20`) |
| Essais sur le compte de Julien | 14 | 7 opérations × 2 façons |
| Essais refusés avec la façon 1 | 7 sur 7 | 1 par opération |
| Réponses contenant une donnée du compte de Julien | 0 | 0 sur A + 14 réponses |
| Comptes de Julien modifiés ou supprimés | 0 | ses données sont vérifiées après les A + 14 demandes |

## Ce que ce cas ne vérifie pas

- l'accès croisé entre deux utilisateurs sans rôle administrateur, couvert par `CASE-AUTH-39` ;
- l'accès aux fonctions d'administration et leur périmètre, couverts par `CASE-ADMIN-01` ;
- l'affichage du libellé « Administrateur » comme auteur à l'écran : le test vérifie seulement que le serveur n'envoie pas l'adresse (décision `P-20` du [sommaire](./sommaire.md)) ;
- l'enregistrement de l'auteur, de la date et du motif de chaque forçage, couvert par `CASE-ADMIN-02` ;
- la suppression d'un compte administrateur, couverte par `CASE-AUTH-79` ;
- les personnes qui ont un accès technique à la base ou au serveur, hors du périmètre de l'application.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_40_administrateur_sans_acces_donnees_personnelles`
**Fichier :** server/tests/tests-integration/auth/case-auth-40.test.ts

## Revue du test automatisé

- [ ] Le test prépare deux rôles pour Nadia et seulement le rôle utilisateur pour Julien.
- [ ] Le test rétablit les données et les sessions avant chaque appel ou essai.
- [ ] Le test lit dans le registre toutes les fonctions d'administration et échoue s'il n'en trouve aucune.
- [ ] Chaque fonction d'administration reçoit une demande valide et est acceptée : une erreur ne prouverait rien.
- [ ] Les listes de l'administration contiennent des données quand elles sont consultées.
- [ ] Pour la façon 2, le test ajoute les deux identifiants de Julien aux paramètres de l'adresse et, si la demande a un contenu, à ce contenu.
- [ ] Sans l'ajout d'un identifiant, chaque opération est une demande complète pour le compte de Nadia ; seule la suppression reste refusée à cause de son rôle.
- [ ] Le test cherche l'adresse électronique, l'identifiant interne et les décimales de Julien dans toutes les réponses ; il compare son âge et ses dates aux champs correspondants.
- [ ] Les valeurs envoyées sont différentes de celles des deux comptes, y compris pour le classement : une modification du mauvais compte est donc visible.
- [ ] Après chaque demande, le test vérifie en base tout le compte de Julien, puis sa session.
- [ ] Pour la façon 2, si la demande est acceptée, le test vérifie qu'elle a agi sur le compte de Nadia.
- [ ] Le forçage de Paul figure bien dans les données consultées, et le test cherche `paul@exemple.re` dans toutes les réponses d'administration.
- [ ] Si un appel ne supprime pas le forçage de Paul, le test vérifie en base que Paul en est toujours l'auteur.
- [ ] Le test échoue si une fonction d'administration renvoie volontairement une donnée du compte de Julien ou l'adresse de Paul.
- [ ] Le test échoue si le rôle administrateur permet volontairement de choisir un autre compte pour l'une des sept opérations.
- [ ] Le nom du test contient `CASE_AUTH_40`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
