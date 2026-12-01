# CASE-AUTH-41 — Export JSON complet et à jour

**Spécification :** `SPEC-AUTH-09`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'utilisateur peut récupérer ses données dans un format lisible et standard
(`REQ-019`) ; l'équipe a choisi le JSON (`ADR-004`). Si cette règle casse, l'export
est incomplet, ancien ou contient les données d'une autre personne (`REQ-105`).

## Cas

```gherkin
Étant donné Julien, inscrit le 15/01/2027 à 10h00 avec son consentement
Et Sarah, inscrite le 16/01/2027 à 10h00 avec son consentement
Et Nadia, inscrite le 17/01/2027 à 10h00 en refusant le consentement
Et des données différentes pour les trois comptes
Quand Julien télécharge l'export de ses données
Alors il reçoit un fichier JSON valide
Et ce fichier contient ses 11 informations avec les valeurs enregistrées
Et il ne contient aucune donnée de Sarah ou de Nadia
Quand Julien choisit une VMA de 18,2 km/h et le classement 1. trail, 2. pêche
Et qu'il télécharge un nouvel export
Alors sa VMA et son classement sont à jour
Et ses neuf autres informations n'ont pas changé
Quand Nadia télécharge l'export de ses données
Alors son consentement est indiqué comme non accordé, sans date d'accord ni de retrait
Et l'export ne contient aucune valeur de forme
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, attestation donnée, consentement accordé |
| Inscription, acceptation des CGU et accord de Julien | 15/01/2027 à 10h00 (La Réunion) |
| Données de Julien au premier export | 43 ans, 71,9 kg, 178,4 cm, 17,3 km/h, 1. pêche, 2. trail |
| Modifications avant son second export | VMA de 18,2 km/h, 1. trail, 2. pêche |
| Compte de Sarah | `sarah@exemple.re`, 52 ans, 64,6 kg, 166,2 cm, 12,8 km/h, 1. trail, 2. pêche |
| Compte de Nadia | `nadia@exemple.re`, consentement refusé, aucune donnée de forme, 1. pêche, 2. trail |
| Informations de l'export | identifiant, date d'inscription, attestation, date d'acceptation des CGU, état du consentement, historique du consentement, âge, poids, taille, VMA et classement |
| Format | fichier JSON téléchargé, en UTF-8, avec des dates ISO 8601 (`ADR-004`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Informations dans chaque export de Julien | 11 sur 11 | 4 sur le compte + 2 sur le consentement + 4 de forme + 1 classement |
| Dates de Julien dans les deux exports | instant `2027-01-15T06:00:00Z` | 15/01/2027 à 10h00 − 4 h ; même instant pour l'inscription, les CGU et l'accord |
| Historique du consentement de Julien | 1 accord, 0 retrait | un seul accord, à l'inscription |
| Informations changées entre ses deux exports | 2 sur 11 | VMA et classement |
| Informations inchangées | 9 sur 11 | 11 − 2 |
| Données d'un autre compte dans chaque export | 0 | seul le compte de la session est exporté |
| Consentement dans l'export de Nadia | non accordé, 0 date | 0 accord + 0 retrait |
| Valeurs de forme dans l'export de Nadia | 0 sur 4 | elle n'a jamais donné son consentement |

## Ce que ce cas ne vérifie pas

- les tentatives d'export du compte d'un autre utilisateur, couvertes par `CASE-AUTH-39` et `CASE-AUTH-40` ;
- l'absence de mot de passe et d'autres secrets, couverte par `CASE-AUTH-42` ;
- la représentation des données non renseignées, couverte par `CASE-AUTH-43` ;
- l'export après un retrait du consentement, couvert par `CASE-AUTH-44` ;
- les données enregistrées mais absentes de la liste de la spec : la liste de 11 informations est conservée (décision `P-21` du [sommaire](./sommaire.md)) ;
- le téléchargement dans un vrai navigateur ;
- le nom du fichier et des champs, que la spec ne définit pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_41_export_json_complet_et_a_jour`
**Fichier :** server/tests/tests-integration/auth/case-auth-41.test.ts

## Revue du test automatisé

- [ ] Le test crée et modifie les données avec les fonctions de l'application.
- [ ] Le test fixe l'horloge injectée avant chaque inscription, puis ouvre une session valide avant chaque export.
- [ ] Le test vérifie que la réponse propose un fichier à télécharger, puis lit son contenu comme du JSON en UTF-8.
- [ ] Le test vérifie les 11 informations et leurs valeurs dans les deux exports de Julien.
- [ ] Le test vérifie que les dates sont au format ISO 8601 et compare les instants, quel que soit le fuseau utilisé pour les écrire.
- [ ] Le test modifie les données entre les deux exports et vérifie que l'ancienne VMA n'est plus dans le second.
- [ ] Dans chaque export, le test cherche les adresses et les décimales des deux autres comptes.
- [ ] Le test vérifie l'état et l'historique du consentement de Nadia, ainsi que ses quatre données de forme.
- [ ] Le test échoue si l'une des 11 informations est volontairement supprimée de l'export.
- [ ] Le test échoue si l'export utilise volontairement d'anciennes données ou contient celles d'un autre compte.
- [ ] Le test échoue si un consentement refusé est volontairement présenté comme accordé ou retiré.
- [ ] Le nom du test contient `CASE_AUTH_41`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
