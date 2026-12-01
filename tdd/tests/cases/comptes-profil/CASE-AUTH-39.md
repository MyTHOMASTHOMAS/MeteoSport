# CASE-AUTH-39 — Accès aux données d'un autre compte refusé

**Spécification :** `SPEC-AUTH-08`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un utilisateur ne peut consulter, modifier, exporter ou supprimer que ses
propres données (`REQ-105`). Si cette règle casse, il peut lire, changer ou effacer
les données d'une autre personne. La réponse ne doit pas non plus révéler si le
compte visé existe. Les demandes normales utilisent toujours le compte de la session
(`ADR-004`) : le test essaie donc d'y ajouter l'identifiant d'un autre compte.

## Cas

```gherkin
Étant donné Julien et Sarah, connectés chacun sur leur appareil
Et des données différentes pour leurs comptes, sauf leur classement 1. trail, 2. pêche
Et un identifiant interne qui ne correspond à aucun compte
Et ces situations de départ, rétablies avant chaque essai
Quand la session de Julien est utilisée pour essayer chaque opération :
  | opération                |
  | consulter le profil      |
  | modifier le profil       |
  | modifier le classement   |
  | retirer le consentement  |
  | changer le mot de passe  |
  | exporter les données     |
  | supprimer le compte      |
Et que chaque opération est essayée de trois façons :
  | façon | essai                                                                |
  | 1     | identifiant interne de Sarah ajouté à la fin de l'adresse            |
  | 2     | identifiant interne inexistant ajouté à la fin de l'adresse          |
  | 3     | adresse normale, avec l'identifiant interne et l'adresse électronique de Sarah ajoutés aux paramètres et au contenu |
Alors aucune réponse ne contient une donnée de Sarah
Et après chaque essai, toutes les données de Sarah sont inchangées
Et sa session est toujours ouverte
Et les façons 1 et 2 sont refusées avec la même réponse pour chaque opération
Et avec la façon 3, la demande est refusée ou ne concerne que le compte de Julien
Et aucune fonction « mon compte » du registre ne prévoit de paramètre pour choisir un compte
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, `Sentier-2026`, 31 ans, 61,3 kg, 161,4 cm, 13,1 km/h, 1. trail, 2. pêche |
| Compte de Sarah | `sarah@exemple.re`, `Mafate-2025`, 47 ans, 82,7 kg, 187,2 cm, 16,9 km/h, 1. trail, 2. pêche |
| Consentement des deux comptes | accordé |
| Inscription et accord de Julien | 15/01/2027 à 10h00 (La Réunion) |
| Inscription et accord de Sarah | 16/01/2027 à 10h00 (La Réunion) |
| Identifiant inexistant | même format que ceux des comptes, absent de la base |
| Modifications envoyées | VMA de 15 km/h ; 1. pêche, 2. trail ; `Lagon-2027` |
| Mot de passe de confirmation | `Sentier-2026`, celui de Julien |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Essais | 21 | 7 opérations × 3 façons |
| Essais refusés avec les façons 1 et 2 | 14 | 7 opérations × 2 façons |
| Comparaisons identiques entre les façons 1 et 2 | 7 sur 7 | 1 comparaison par opération |
| Réponses contenant une donnée de Sarah | 0 sur 21 | la session de Julien ne donne pas accès à son compte |
| Comptes de Sarah modifiés ou supprimés | 0 sur 21 | ses données sont vérifiées après chaque essai |
| Fonctions « mon compte » avec un paramètre de compte | 0 | le compte visé est toujours celui de la session (`ADR-004`) |

## Ce que ce cas ne vérifie pas

- l'accès par un administrateur, couvert par `CASE-AUTH-40` ;
- le contenu normal de l'export, couvert par `CASE-AUTH-41` ;
- le tracé validé d'un autre utilisateur, couvert par `CASE-GPX-15` ;
- l'accès sans session, couvert par `CASE-AUTH-11` ;
- l'identifiant déjà utilisé à l'inscription, qui révèle l'existence du compte par choix de l'équipe et est couvert par `CASE-AUTH-04` ;
- la formulation exacte des messages et les codes de réponse : la fiche demande seulement que ceux des façons 1 et 2 soient identiques.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_39_acces_croise_refuse_pour_chaque_operation`
**Fichier :** server/tests/tests-integration/auth/case-auth-39.test.ts

## Revue du test automatisé

- [ ] Le test rétablit les deux comptes et leurs sessions avant chacun des 21 essais.
- [ ] Le test lit l'identifiant interne de Sarah en base et vérifie que l'identifiant inexistant n'y figure pas.
- [ ] Pour la façon 3, le test ajoute les deux identifiants de Sarah aux paramètres de l'adresse et, si la demande a un contenu, à ce contenu.
- [ ] Sans l'ajout d'un identifiant, chaque demande est valide pour Julien.
- [ ] Les valeurs envoyées sont différentes de celles des deux comptes, y compris pour le classement : une modification du mauvais compte est donc visible.
- [ ] Le test cherche l'adresse électronique, l'identifiant interne et les décimales de Sarah dans le contenu et les en-têtes des réponses ; il compare son âge et ses dates aux champs correspondants.
- [ ] Après chaque essai, le test vérifie en base tout le compte de Sarah : identifiant, haché du mot de passe, attestation, dates, profil, consentement et classement. Il vérifie aussi sa session.
- [ ] Pour les façons 1 et 2, le test compare le code, tout le contenu et les en-têtes, sauf ceux qui varient à chaque réponse, comme la date.
- [ ] Pour la façon 3, si la demande est acceptée, le test vérifie qu'elle a agi sur le compte de Julien.
- [ ] Le test parcourt le registre pour vérifier les paramètres des fonctions « mon compte ».
- [ ] Le test échoue si l'identifiant reçu remplace volontairement celui de la session pour l'une des sept opérations.
- [ ] Le test échoue si la réponse est volontairement différente pour un compte existant et un compte inexistant.
- [ ] Le nom du test contient `CASE_AUTH_39`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
