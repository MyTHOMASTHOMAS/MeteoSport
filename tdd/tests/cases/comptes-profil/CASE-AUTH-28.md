# CASE-AUTH-28 — Aucune donnée de forme enregistrée sans consentement

**Spécification :** `SPEC-AUTH-05`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Le serveur n'enregistre l'âge, le poids, la taille et la VMA qu'avec un
consentement en cours (`REQ-018`, `R-13`). Si cette règle casse, des données sont
enregistrées sans accord. Masquer les champs à l'écran ne suffit pas, car une
demande peut être envoyée directement au serveur.

## Cas

```gherkin
Étant donné "julien@exemple.re", qui a refusé le consentement à l'inscription
Et "sarah@exemple.re", qui a donné puis retiré son consentement
Et "nadia@exemple.re", dont le consentement est accordé
Et aucune donnée de forme enregistrée pour ces trois comptes
Quand Julien et Sarah envoient chacun les cinq demandes suivantes :
  | demande | contenu                                |
  | 1       | 35 ans                                 |
  | 2       | 70 kg                                  |
  | 3       | 175 cm                                 |
  | 4       | VMA de 14 km/h                         |
  | 5       | 35 ans, 70 kg, 175 cm, VMA de 14 km/h  |
Alors chaque demande est refusée avec un message qui invite à donner son consentement
Et après chaque demande, aucune donnée de forme n'est enregistrée
Et aucun des deux comptes n'a de consentement en cours
Quand Nadia envoie la demande 5
Alors la demande est acceptée et ses quatre données sont enregistrées
```

## Données

| Élément | Valeur |
|---|---:|
| Consentement de Julien | refusé à l'inscription |
| Consentement de Sarah | accordé, puis retiré avant les demandes |
| Consentement de Nadia | accordé |
| Valeurs envoyées | 35 ans, 70 kg, 175 cm, VMA de 14 km/h |
| Demandes | les 4 données une par une, puis les 4 ensemble |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Demandes refusées | 10 | 2 comptes sans consentement × 5 demandes |
| Données enregistrées pour Julien et Sarah | 0 sur 8 | 2 comptes × 4 données, 0 enregistrée |
| Consentements en cours pour Julien et Sarah | 0 sur 2 | envoyer des données ne vaut pas accord |
| Données enregistrées pour Nadia | 4 sur 4 | la même demande est acceptée avec un consentement |

## Ce que ce cas ne vérifie pas

- l'état des champs et le message à l'écran (cas limite 2) : voir `P-18` dans le [sommaire](./sommaire.md) ;
- l'absence de données juste après une inscription sans consentement, couverte par `CASE-AUTH-05` ;
- l'effacement des données lors du retrait, couvert par `CASE-AUTH-29` ;
- le consentement donné depuis le profil, couvert par `CASE-AUTH-32` ;
- le contrôle des valeurs saisies, couvert par `CASE-AUTH-34` et `CASE-AUTH-66` ;
- la formulation exacte du message affiché.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_28_aucune_donnee_de_forme_sans_consentement`
**Fichier :** server/tests/tests-integration/auth/case-auth-28.test.ts

## Revue du test automatisé

- [ ] Le test prépare le refus, l'accord et le retrait avec les fonctions de l'application.
- [ ] Le test envoie les cinq demandes directement au serveur, pour chacun des deux comptes sans consentement.
- [ ] Le test vérifie que le message invite à donner son consentement.
- [ ] Le test vérifie les quatre données et le consentement en base après chaque demande.
- [ ] Le test envoie les mêmes valeurs avec le compte de Nadia pour montrer qu'elles sont valides.
- [ ] Le test échoue si le contrôle du consentement est volontairement supprimé du serveur.
- [ ] Le test échoue si un consentement retiré est volontairement traité comme un accord.
- [ ] Le test échoue si l'envoi de données donne volontairement le consentement.
- [ ] Le nom du test contient `CASE_AUTH_28`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
