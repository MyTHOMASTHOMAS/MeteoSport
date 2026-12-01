# CASE-AUTH-35 — Données absentes remplacées par des valeurs par défaut signalées

**Spécification :** `SPEC-AUTH-06`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Une donnée absente est remplacée par une valeur par défaut, et
l'utilisateur en est averti (`R-17`). Si cette règle casse, un calcul échoue ou
paraît personnalisé alors qu'il ne l'est pas. Une valeur saisie reste personnelle,
même si elle est égale à la valeur par défaut.

## Cas

```gherkin
Étant donné un profil par défaut de 40 ans, 75 kg, 170 cm et une VMA de 12 km/h
Et quatre utilisateurs dont le consentement est en cours
Et les données saisies suivantes :
  | utilisateur | âge    | poids  | taille  | VMA     |
  | Julien      | 35 ans | 70 kg  | 175 cm  | absente |
  | Sarah       | absent | absent | absente | absente |
  | Nadia       | 35 ans | 70 kg  | 175 cm  | 12 km/h |
  | Paul        | 35 ans | 70 kg  | 175 cm  | 14 km/h |
Quand le serveur prépare le profil utilisé pour leurs calculs
Alors il utilise une VMA de 12 km/h pour Julien et signale seulement cette valeur
Et il utilise les quatre valeurs par défaut pour Sarah et les signale toutes
Et il utilise les données saisies de Nadia et de Paul sans rien signaler
Quand Paul efface sa VMA et que le serveur prépare de nouveau son profil
Alors il utilise une VMA de 12 km/h pour Paul et signale seulement cette valeur
Et aucune valeur par défaut n'est enregistrée comme une donnée saisie
```

## Données

| Élément | Valeur |
|---|---:|
| Profil par défaut, fixé dans les paramètres du test | 40 ans, 75 kg, 170 cm, VMA de 12 km/h |
| Julien | 35 ans, 70 kg, 175 cm, VMA absente |
| Sarah | aucune donnée saisie |
| Nadia | 35 ans, 70 kg, 175 cm, VMA saisie de 12 km/h, égale à la valeur par défaut |
| Paul | 35 ans, 70 kg, 175 cm, VMA de 14 km/h, puis effacée |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Valeurs signalées au premier calcul du profil | 5 | 1 pour Julien + 4 pour Sarah + 0 pour Nadia + 0 pour Paul |
| VMA de Julien | 12 km/h, par défaut | VMA absente |
| VMA de Nadia | 12 km/h, saisie | elle est enregistrée, même si elle est égale à la valeur par défaut |
| VMA de Paul | 14 km/h saisie, puis 12 km/h par défaut | sa VMA est effacée entre les deux vérifications |
| Valeurs signalées pour Paul | 0, puis 1 | 0 + 1 donnée effacée |
| Données enregistrées à la fin | 10 | Julien 3 + Sarah 0 + Nadia 4 + Paul 3 |

## Ce que ce cas ne vérifie pas

- l'indication de l'origine des valeurs dans le profil, couverte par `CASE-AUTH-36` ;
- l'utilisation des valeurs et les avertissements dans les calculs, couverts par `CASE-CALC-03`, `CASE-CALC-07` et `CASE-CALC-12` ;
- les valeurs par défaut après le retrait du consentement, couvertes par `CASE-AUTH-29` ;
- le consentement après l'effacement des données, couvert par `CASE-AUTH-65` ;
- la modification des valeurs par défaut (cas limite 6), que la spec renvoie à `SPEC-ARCH-05` et à `SPEC-CALC-01` à `03` ;
- les valeurs par défaut de l'application, à valider à la recette : celles du test sont des exemples ;
- le regroupement des avertissements : la spec en autorise un seul s'il nomme toutes les données concernées.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_35_donnees_absentes_remplacees_et_signalees`
**Fichier :** server/tests/tests-integration/auth/case-auth-35.test.ts

## Revue du test automatisé

- [ ] Le test fixe les quatre valeurs par défaut dans les paramètres.
- [ ] Le test utilise le service de l'application qui prépare le profil pour les calculs, sans lancer de calcul.
- [ ] Le test vérifie la valeur et l'origine des quatre données de chaque utilisateur.
- [ ] Le test vérifie la liste exacte des valeurs par défaut signalées, y compris lorsqu'elle est vide.
- [ ] La VMA saisie de Nadia est égale à la valeur par défaut, mais n'est pas signalée.
- [ ] Le test vérifie le profil de Paul avant et après l'effacement de sa VMA.
- [ ] Le test vérifie en base qu'aucune valeur par défaut n'est enregistrée comme une donnée saisie.
- [ ] Le test échoue si une valeur par défaut n'est volontairement pas utilisée ou pas signalée.
- [ ] Le test échoue si l'origine est volontairement déduite en comparant la valeur saisie à la valeur par défaut.
- [ ] Le nom du test contient `CASE_AUTH_35`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
