# CASE-AUTH-05 — Consentement refusé : compte créé sans donnée de forme

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Le consentement aux données de forme physique est un choix libre : le
refuser n'empêche pas l'inscription (`REQ-018`, `R-13`). Si cette règle casse,
l'utilisateur est obligé de consentir, ou des données sont enregistrées sans son
accord. Les valeurs par défaut servent aux calculs : elles ne doivent pas être
enregistrées comme des données de l'utilisateur.

## Cas

```gherkin
Étant donné un visiteur sans session et aucun compte enregistré
Quand il envoie une inscription valide en refusant le consentement aux données de forme
Alors son compte est créé
Et son consentement n'est pas accordé
Et aucune valeur d'âge, de poids, de taille ou de VMA n'est enregistrée
```

## Données

| Élément | Valeur |
|---|---:|
| Identifiant | `julien@exemple.re` |
| Mot de passe | `Sentier-2026` (12 caractères) |
| Attestation « 15 ans ou plus » | cochée |
| Acceptation des CGU | cochée |
| Consentement aux données de forme | refusé |
| Classement des sports | 1. trail, 2. pêche |
| Comptes avant l'inscription | 0 |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Comptes après l'inscription | 1 | 0 + 1 compte créé |
| Consentement | non accordé | choix envoyé par le visiteur |
| Données de forme enregistrées | 0 sur 4 | âge, poids, taille et VMA absents |

## Ce que ce cas ne vérifie pas

- le refus d'une saisie ultérieure sans consentement, couvert par `CASE-AUTH-28` ;
- l'utilisation et le signalement des valeurs par défaut, couverts par `CASE-AUTH-35` ;
- l'absence de choix pré-coché, couverte par `CASE-AUTH-27` ;
- le consentement donné plus tard, couvert par `CASE-AUTH-32`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_05_consentement_refuse_compte_sans_donnee_de_forme`
**Fichier :** server/tests/tests-integration/auth/case-auth-05.test.ts

## Revue du test automatisé

- [ ] Le test envoie un refus explicite, et pas un consentement absent.
- [ ] Le test vérifie que le compte est créé malgré le refus.
- [ ] Le test vérifie les quatre données de forme une par une, dans les données enregistrées.
- [ ] Le test échoue si le consentement est volontairement rendu obligatoire dans le code.
- [ ] Le test échoue si le code enregistre les valeurs par défaut dans le profil.
- [ ] Le nom du test contient `CASE_AUTH_05`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
