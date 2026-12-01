# CASE-AUTH-43 — Données non renseignées dans l'export

**Spécification :** `SPEC-AUTH-09`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'export indique clairement les données que l'utilisateur n'a pas
renseignées (`REQ-019`). Si cette règle casse, une valeur par défaut peut passer pour
une donnée fournie par l'utilisateur. Une valeur réellement saisie doit être
exportée, même si elle est égale à la valeur par défaut.

## Cas

```gherkin
Étant donné un profil par défaut de 40 ans, 75 kg, 170 cm et une VMA de 12 km/h
Et Julien, qui a donné son consentement sans saisir de donnée de forme
Et Sarah, qui a donné son consentement et saisi 70,5 kg et une VMA de 12 km/h
Quand chacun télécharge l'export de ses données
Alors les deux exports sont produits
Et les quatre données de Julien sont présentes et valent null
Et l'âge et la taille de Sarah sont présents et valent null
Et le poids de Sarah vaut 70,5 et sa VMA vaut 12
```

## Données

| Élément | Valeur |
|---|---:|
| Profil par défaut, fixé dans les paramètres du test | 40 ans, 75 kg, 170 cm, VMA de 12 km/h |
| Compte de Julien | `julien@exemple.re`, consentement accordé, aucune donnée saisie |
| Compte de Sarah | `sarah@exemple.re`, consentement accordé, 70,5 kg et 12 km/h saisis |
| Donnée non renseignée dans l'export | `null` (`ADR-004`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Données de forme présentes dans les exports | 8 sur 8 | 2 exports × 4 données |
| Données à `null` | 6 sur 8 | 4 pour Julien + 2 pour Sarah |
| Données avec une valeur | 2 sur 8 | 8 − 6 : poids et VMA de Sarah |
| VMA de Sarah | 12 | valeur saisie, même si elle est égale à la valeur par défaut |
| Valeurs par défaut utilisées pour remplir l'export | 0 | seules les valeurs saisies sont exportées |

## Ce que ce cas ne vérifie pas

- l'utilisation des valeurs par défaut dans les calculs, couverte par `CASE-AUTH-35` ;
- l'origine des valeurs affichée dans le profil, couverte par `CASE-AUTH-36` ;
- les autres informations de l'export, couvertes par `CASE-AUTH-41` ;
- l'export sans consentement ou après son retrait, couvert par `CASE-AUTH-41` et `CASE-AUTH-44`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_43_export_donnees_non_renseignees_sans_defaut`
**Fichier :** server/tests/tests-integration/auth/case-auth-43.test.ts

## Revue du test automatisé

- [ ] Le test fixe les quatre valeurs par défaut dans les paramètres.
- [ ] Le test enregistre les données de Sarah avec la fonction du profil.
- [ ] Le test vérifie que les quatre champs sont présents dans chaque export.
- [ ] Le test attend `null`, et refuse un champ absent, un zéro, un texte vide ou une valeur par défaut.
- [ ] Le test vérifie que la VMA de Sarah, égale à la valeur par défaut, est bien exportée.
- [ ] Le test échoue si les données absentes sont volontairement remplacées par les valeurs par défaut ou retirées de l'export.
- [ ] Le test échoue si une valeur saisie est volontairement masquée parce qu'elle est égale à la valeur par défaut.
- [ ] Le nom du test contient `CASE_AUTH_43`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
