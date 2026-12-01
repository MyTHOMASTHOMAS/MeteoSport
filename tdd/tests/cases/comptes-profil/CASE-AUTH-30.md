# CASE-AUTH-30 — Retrait du consentement : compte et preuves conservés

**Spécification :** `SPEC-AUTH-05`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Retirer son consentement n'efface que les données de forme. Le compte,
l'attestation d'âge et le classement des sports sont conservés. Les dates d'accord
et de retrait sont aussi gardées comme preuve, par décision de l'équipe. Si cette
règle casse, l'utilisateur peut perdre son accès ou ses choix, et l'équipe ne peut
plus prouver quand l'accord a été donné ou retiré. Cette fiche vérifie aussi la date
demandée par `AC-1`.

## Cas

```gherkin
Étant donné "julien@exemple.re" et "sarah@exemple.re", inscrits le 15/01/2027 à 10h00
Et leur attestation d'âge et leur consentement donnés à l'inscription
Et le classement 1. pêche, 2. trail pour les deux comptes
Et une VMA de 17,3 km/h pour Julien, mais aucune donnée de forme pour Sarah
Alors la date d'accord enregistrée pour chaque compte est le 15/01/2027
Quand ils se connectent et retirent leur consentement le 20/01/2027 à 10h00
Alors leurs comptes existent toujours
Et leurs attestations d'âge et leurs classements sont inchangés
Et pour chaque compte, l'accord du 15/01/2027 et le retrait du 20/01/2027 sont enregistrés
Et chacun peut se connecter depuis un nouvel appareil
```

## Données

| Élément | Valeur |
|---|---:|
| Compte de Julien | `julien@exemple.re`, mot de passe `Sentier-2026`, VMA de 17,3 km/h |
| Compte de Sarah | `sarah@exemple.re`, mot de passe `Mafate-2025`, aucune donnée de forme |
| Attestation « 15 ans ou plus » | donnée pour les deux comptes |
| Classement des deux comptes | 1. pêche, 2. trail |
| Inscription et accord, avec l'horloge injectée | 15/01/2027 à 10h00 (La Réunion) |
| Retrait, avec l'horloge injectée | 20/01/2027 à 10h00 (La Réunion) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Comptes après les retraits | 2 | 2 − 0 supprimé |
| Attestations d'âge conservées | 2 sur 2 | une par compte |
| Classements conservés | 2 sur 2 | 1. pêche, 2. trail pour chaque compte |
| Dates d'accord et de retrait | 15/01/2027 et 20/01/2027 | dates de l'horloge injectée, 5 jours d'écart |
| Dates enregistrées | 4 | 2 comptes × (1 accord + 1 retrait) |
| Connexions depuis un nouvel appareil | 2 sur 2 acceptées | les deux comptes restent utilisables |

## Ce que ce cas ne vérifie pas

- l'effacement des données de forme et les valeurs par défaut, couverts par `CASE-AUTH-29` ;
- le choix jamais pré-coché, couvert par `CASE-AUTH-27` ;
- plusieurs accords successifs, couverts par `CASE-AUTH-32` ;
- les dates dans l'export, couvertes par `CASE-AUTH-44` ;
- l'effacement de ces informations avec le compte, couvert par `CASE-AUTH-45` ;
- un second retrait sans nouvel accord, que la spec ne définit pas ;
- la durée de conservation de ces informations (`ZO-26`, à fixer par le client).

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_30_retrait_conserve_compte_et_preuves`
**Fichier :** server/tests/tests-integration/auth/case-auth-30.test.ts

## Revue du test automatisé

- [ ] Le test utilise l'horloge injectée pour l'accord et le retrait, sans date écrite directement en base.
- [ ] Le test vérifie la date d'accord en base avant et après le retrait.
- [ ] Le test ouvre de nouvelles sessions avant les retraits, afin que leur expiration n'ait pas d'effet sur le résultat.
- [ ] Le test vérifie le retrait avec et sans donnée de forme.
- [ ] Le test vérifie les comptes, les attestations, les classements et les dates en base.
- [ ] Après les retraits, le test connecte les deux comptes depuis de nouveaux clients.
- [ ] Le test échoue si la date d'accord ou de retrait n'est volontairement pas enregistrée, ou si la date d'accord est effacée au retrait.
- [ ] Le test échoue si le retrait efface volontairement le compte, l'attestation ou le classement.
- [ ] Le test échoue si le retrait n'est volontairement pas enregistré lorsqu'il n'y a aucune donnée de forme.
- [ ] Le nom du test contient `CASE_AUTH_30`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
