# CASE-AUTH-33 — Chaque donnée du profil : saisie, modification et effacement

**Spécification :** `SPEC-AUTH-06`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'utilisateur peut saisir, modifier et effacer séparément son âge, son
poids, sa taille et sa VMA (`REQ-016`, `R-17`). Si cette règle casse, il ne peut
plus corriger une donnée, ou en modifier une change les autres sans le prévenir.

## Cas

```gherkin
Étant donné "julien@exemple.re", dont le consentement est en cours
Et aucune donnée de forme enregistrée
Quand il effectue une par une les actions suivantes, dans l'ordre :
  | action       | âge    | poids | taille | VMA     |
  | saisir       | 35 ans | 70 kg | 175 cm | 14 km/h |
  | modifier     | 36 ans | 71 kg | 176 cm | 15 km/h |
  | effacer      | vide   | vide  | vide   | vide    |
Alors chacune des 12 actions est acceptée
Et après chaque action, la donnée concernée a la valeur attendue
Et les trois autres données n'ont pas changé
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re`, consentement en cours |
| Ordre des données pour chaque type d'action | âge, poids, taille, VMA |
| Valeurs saisies | 35 ans, 70 kg, 175 cm, 14 km/h |
| Valeurs modifiées | 36 ans, 71 kg, 176 cm, 15 km/h |
| Effacements | les quatre données, une par une |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Actions acceptées | 12 | 4 données × 3 types d'action |
| Données enregistrées après chaque saisie | 1, 2, 3, puis 4 | une donnée de plus à chaque saisie |
| Données enregistrées après chaque modification | 4 | 4 + 0 : seule une valeur change |
| Données enregistrées après chaque effacement | 3, 2, 1, puis 0 | une donnée de moins à chaque effacement |
| Autres données modifiées par erreur | 0 | 12 actions × 0 |

## Ce que ce cas ne vérifie pas

- les limites des valeurs, couvertes par `CASE-AUTH-34` ;
- les valeurs non numériques ou décimales, couvertes par `CASE-AUTH-66` ;
- les valeurs par défaut après un effacement, couvertes par `CASE-AUTH-35` ;
- le consentement et l'attestation après un effacement, couverts par `CASE-AUTH-65` ;
- les données retrouvées sur un autre appareil, couvertes par `CASE-AUTH-13` ;
- la saisie sans consentement, couverte par `CASE-AUTH-28`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_33_quatre_donnees_saisies_modifiees_effacees`
**Fichier :** server/tests/tests-integration/auth/case-auth-33.test.ts

## Revue du test automatisé

- [ ] Le test effectue les 12 actions une par une avec les fonctions de l'application.
- [ ] Après chaque action, le test vérifie les quatre données en base.
- [ ] Le test vérifie que les données effacées sont absentes, et pas égales à zéro ni à une valeur par défaut.
- [ ] Le test échoue si la saisie, la modification ou l'effacement d'une des quatre données est volontairement supprimé.
- [ ] Le test échoue si une action sur une donnée en modifie volontairement une autre.
- [ ] Le nom du test contient `CASE_AUTH_33`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
