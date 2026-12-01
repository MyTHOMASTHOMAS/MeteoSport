# CASE-AUTH-06 — Dates, attestation d'âge et choix de consentement enregistrés

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** `AC-6`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Le compte conserve la date d'inscription, la date d'acceptation des CGU,
l'attestation d'âge et le choix de consentement. Si cette règle casse, l'équipe ne
peut plus prouver dans quelles conditions un compte a été créé. Enregistrer les
deux dates est une décision de l'équipe, hors lettre du CDC.

## Cas

```gherkin
Étant donné l'horloge injectée fixée au 15/01/2027 à 10h00, heure de La Réunion
Et un visiteur sans session et aucun compte enregistré
Quand il envoie une inscription valide avec le consentement <choix>
Alors la date d'inscription enregistrée avec le compte est le 15/01/2027
Et la date d'acceptation des CGU enregistrée est le 15/01/2027
Et l'attestation « 15 ans ou plus » est enregistrée comme donnée
Et le choix de consentement enregistré est <choix>

Exemples :
  | choix    |
  | accordé  |
  | refusé   |
```

## Données

| Élément | Valeur |
|---|---:|
| Horloge injectée | 15/01/2027 à 10h00 (La Réunion, UTC+4) |
| Identifiant | `julien@exemple.re` |
| Mot de passe | `Sentier-2026` (12 caractères) |
| Attestation « 15 ans ou plus » | cochée |
| Acceptation des CGU | cochée |
| Consentement aux données de forme | accordé, puis refusé (base vidée entre les deux essais) |
| Classement des sports | 1. trail, 2. pêche |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Horloge injectée en UTC | 15/01/2027 à 06h00 | 10h00 − 4 h |
| Date d'inscription | 15/01/2027 | date de l'horloge injectée |
| Date d'acceptation des CGU | 15/01/2027 | acceptation envoyée avec l'inscription |
| Attestation d'âge | donnée | case cochée |
| Choix de consentement, essai 1 | accordé | choix envoyé |
| Choix de consentement, essai 2 | refusé | choix envoyé |

## Ce que ce cas ne vérifie pas

- la date du consentement accordé à l'inscription, vérifiée par `CASE-AUTH-30` ;
- la présence de ces informations dans l'export, couverte par `CASE-AUTH-41` ;
- la conservation de l'attestation après un retrait du consentement, couverte par `CASE-AUTH-30` ;
- leur effacement avec le compte, couvert par `CASE-AUTH-45` ;
- l'heure exacte et la version des CGU acceptées, que `AC-6` ne demande pas ;
- la durée de conservation de ces informations (`ZO-26`, à fixer par le client).

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_06_preuves_inscription_enregistrees`
**Fichier :** server/tests/tests-integration/auth/case-auth-06.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée, fixée au 15/01/2027 à 10h00 à La Réunion.
- [ ] Le test lit les quatre informations dans les données enregistrées, et pas dans la réponse à l'inscription.
- [ ] Le test essaie le consentement accordé, puis refusé.
- [ ] Le test échoue si le code lit l'heure du poste ou de la base au lieu de l'horloge injectée.
- [ ] Le test échoue si l'enregistrement de l'une des quatre informations est volontairement supprimé du code.
- [ ] Le nom du test contient `CASE_AUTH_06`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
