# CASE-AUTH-65 — Données effacées par l'utilisateur : consentement toujours actif

**Spécification :** `SPEC-AUTH-05`
**Critère d'acceptation :** aucun AC dédié ; cas limites 6 et 8 (et `SPEC-AUTH-06`, cas limites 5 et 8)
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Effacer soi-même ses données ne vaut pas un retrait du consentement et ne
change pas l'attestation d'âge. Si cette règle casse, l'utilisateur peut perdre son
accord sans l'avoir demandé, ou ne plus remplir une condition de son compte parce
qu'il a effacé son âge.

## Cas

```gherkin
Étant donné "julien@exemple.re", inscrit le 15/01/2027 avec son attestation d'âge
Et son consentement donné à l'inscription
Et son profil : 35 ans, 70 kg, 175 cm et une VMA de 14 km/h
Quand il se connecte le 20/01/2027 et efface seulement son âge
Alors ses trois autres données sont inchangées
Et son consentement est toujours en cours
Et son attestation d'âge est inchangée
Quand il efface ensuite son poids, sa taille et sa VMA
Alors aucune donnée de forme n'est enregistrée
Et son consentement est toujours en cours, avec un accord du 15/01/2027 et aucun retrait
Et son attestation d'âge est inchangée
Quand il enregistre une VMA de 15 km/h sans redonner son consentement
Alors la demande est acceptée et cette VMA est enregistrée
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re` |
| Inscription, attestation et accord | 15/01/2027 à 10h00 (La Réunion) |
| Données de départ | 35 ans, 70 kg, 175 cm, VMA de 14 km/h |
| Effacements | 20/01/2027 à 10h00 : l'âge, puis les trois autres données |
| Nouvelle saisie | VMA de 15 km/h, sans nouvel accord |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Données après l'effacement de l'âge | 3 sur 4 | 4 − 1 |
| Données après les autres effacements | 0 sur 4 | 3 − 3 |
| Attestation d'âge après chaque étape | inchangée | elle est séparée de l'âge du profil |
| Dates dans l'historique du consentement | 1 | 1 accord + 0 retrait |
| Données après la nouvelle saisie | 1 sur 4 | 0 + 1 : VMA de 15 km/h |

## Ce que ce cas ne vérifie pas

- les champs toujours modifiables à l'écran, couverts par `CASE-AUTH-75` ; le test vérifie que le serveur accepte une nouvelle saisie ;
- la saisie, la modification et l'effacement de chaque donnée, couverts par `CASE-AUTH-33` ;
- l'application et le signalement des valeurs par défaut, couverts par `CASE-AUTH-35` ;
- le retrait explicite du consentement, couvert par `CASE-AUTH-29` et `CASE-AUTH-30`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_65_effacement_par_utilisateur_garde_consentement`
**Fichier :** server/tests/tests-integration/auth/case-auth-65.test.ts

## Revue du test automatisé

- [ ] Le test efface les données avec la fonction de modification du profil, sans utiliser le retrait du consentement.
- [ ] Le test efface d'abord l'âge seul, puis les trois autres données.
- [ ] Le test vérifie en base les données, le consentement, ses dates et l'attestation après l'effacement de l'âge, puis des autres données.
- [ ] Le test enregistre la nouvelle VMA sans donner un nouvel accord.
- [ ] Le test échoue si l'effacement de la dernière donnée retire volontairement le consentement.
- [ ] Le test échoue si l'effacement de l'âge supprime volontairement l'attestation d'âge.
- [ ] Le nom du test contient `CASE_AUTH_65`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
