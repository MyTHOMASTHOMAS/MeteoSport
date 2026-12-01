# CASE-AUTH-13 — Profil et classement retrouvés sur un autre appareil

**Spécification :** `SPEC-AUTH-02`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le profil et le classement des sports appartiennent au compte, pas à un
appareil (`REQ-015`). Si cette règle casse, les calculs ou les comparaisons peuvent
utiliser des valeurs différentes ou anciennes selon l'appareil.

## Cas

```gherkin
Étant donné l'utilisateur "julien@exemple.re", qui a donné son consentement
Et son profil : 35 ans, 70 kg, 175 cm et une VMA de 14 km/h
Et son classement 1. trail, 2. pêche
Et l'appareil A connecté à son compte
Quand il enregistre depuis A : 36 ans, 71 kg, 176 cm et une VMA de 15 km/h
Et le classement 1. pêche, 2. trail
Et il se connecte ensuite sur l'appareil B
Alors B retrouve les cinq éléments enregistrés depuis A
Quand il enregistre depuis B une VMA de 16 km/h et le classement 1. trail, 2. pêche
Et il recharge ses données sur A, resté connecté
Alors A retrouve la VMA et le classement enregistrés depuis B
Et l'âge, le poids et la taille restent 36 ans, 71 kg et 176 cm
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re`, consentement accordé |
| Valeurs de départ | 35 ans, 70 kg, 175 cm, VMA de 14 km/h ; 1. trail, 2. pêche |
| Valeurs enregistrées depuis A | 36 ans, 71 kg, 176 cm, VMA de 15 km/h ; 1. pêche, 2. trail |
| Valeurs enregistrées depuis B | VMA de 16 km/h ; 1. trail, 2. pêche |
| Ordre des connexions | A au départ, B après les modifications faites depuis A |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Éléments modifiés depuis A et retrouvés sur B | 5 sur 5 | 4 données de forme + 1 classement |
| Éléments modifiés depuis B et retrouvés sur A | 2 sur 2 | 1 VMA + 1 classement |
| Éléments non modifiés depuis B | 3 sur 3 inchangés | 5 − 2 : âge, poids et taille |
| Profil final | 36 ans, 71 kg, 176 cm, VMA de 16 km/h | dernière valeur enregistrée de chaque donnée |
| Classement final | 1. trail, 2. pêche | dernier classement enregistré, depuis B |

## Ce que ce cas ne vérifie pas

- la saisie, la modification et l'effacement de chaque donnée, couverts par `CASE-AUTH-33` ;
- la modification du classement sur un seul appareil, couverte par `CASE-AUTH-37` ;
- la séparation des données entre deux comptes, couverte par `CASE-AUTH-39` ;
- les recherches, itinéraires et historiques de sortie, qui ne sont pas synchronisés ;
- deux modifications simultanées et la mise à jour sans rechargement, que la spec ne définit pas ;
- la durée de conservation du profil et du classement (`ZO-26`, à fixer par le client).

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_13_profil_et_classement_retrouves_sur_autre_appareil`
**Fichier :** server/tests/tests-integration/auth/case-auth-13.test.ts

## Revue du test automatisé

- [ ] Le test utilise deux clients avec des sessions différentes du même compte.
- [ ] Le test connecte B seulement après les modifications faites depuis A.
- [ ] Le test vérifie les quatre données de forme et le classement sur B.
- [ ] Le test recharge A après les modifications faites depuis B, sans le reconnecter.
- [ ] Le test vérifie que l'âge, le poids et la taille n'ont pas changé.
- [ ] Le test échoue si le profil ou le classement est volontairement enregistré dans la session au lieu du compte.
- [ ] Le nom du test contient `CASE_AUTH_13`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
