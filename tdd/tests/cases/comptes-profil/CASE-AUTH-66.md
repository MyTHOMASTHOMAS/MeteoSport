# CASE-AUTH-66 — Valeurs non numériques et décimales

**Spécification :** `SPEC-AUTH-06`
**Critère d'acceptation :** aucun AC dédié ; cas limites 2 et 3
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Une valeur non numérique ne doit pas être utilisée dans les calculs
(`REQ-016`). Les décimales sont acceptées pour le poids, la taille et la VMA, mais
pas pour l'âge, qui doit être un nombre entier. Cette règle de l'âge est une
hypothèse de l'équipe, à valider à la recette. Si ces règles cassent, une donnée est
fausse, arrondie sans prévenir ou refusée à tort.

## Cas

```gherkin
Étant donné "julien@exemple.re", dont le consentement est en cours
Et avant chaque essai, son profil est de 35 ans, 70 kg, 175 cm et 14 km/h
Quand il envoie séparément chaque valeur du tableau :
  | donnée | valeur    | résultat |
  | âge    | "abc"     | refusée  |
  | poids  | "abc"     | refusée  |
  | taille | "abc"     | refusée  |
  | VMA    | "abc"     | refusée  |
  | âge    | 35,5 ans  | refusée  |
  | poids  | 70,5 kg   | acceptée |
  | taille | 175,5 cm  | acceptée |
  | VMA    | 13,5 km/h | acceptée |
Alors chaque essai donne le résultat du tableau
Et chaque refus contient un message et laisse le profil inchangé
Et pour 35,5 ans, le message demande un nombre entier d'années
Et chaque valeur acceptée est enregistrée sans arrondi
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re`, consentement en cours |
| Profil avant chaque essai | 35 ans, 70 kg, 175 cm, VMA de 14 km/h |
| Valeur non numérique | texte `abc`, pour chacune des quatre données |
| Âge décimal | 35,5 ans, entre 15 et 100 |
| Autres valeurs décimales | 70,5 kg, 175,5 cm et 13,5 km/h, toutes dans leur plage |
| Envoi des valeurs décimales | nombres envoyés directement au serveur |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Essais | 8 | 4 non numériques + 4 décimales |
| Valeurs refusées | 5 | 4 non numériques + 1 âge décimal |
| Valeurs acceptées | 3 | 8 − 5 : poids, taille et VMA |
| Profils modifiés par une valeur refusée | 0 | 5 × 0 |
| Valeurs décimales enregistrées | 70,5, 175,5 et 13,5 | mêmes valeurs que celles envoyées, sans arrondi |

## Ce que ce cas ne vérifie pas

- les valeurs hors plage et négatives, couvertes par `CASE-AUTH-34` ;
- la saisie d'une virgule ou d'un point à l'écran, couverte par `CASE-AUTH-80` ;
- un nombre envoyé comme un texte (par exemple `"35"`) ou un texte vide, que la spec ne définit pas ;
- le nombre maximal de décimales, que la spec ne définit pas ;
- la formulation exacte des messages.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_66_format_des_valeurs_du_profil`
**Fichier :** server/tests/tests-integration/auth/case-auth-66.test.ts

## Revue du test automatisé

- [ ] Le test rétablit le profil de départ avant chaque essai.
- [ ] Le test envoie une seule donnée à tester par essai, directement au serveur.
- [ ] Les valeurs décimales sont envoyées comme des nombres et se trouvent dans leur plage.
- [ ] Le test vérifie que chaque refus contient un message et laisse le profil inchangé en base.
- [ ] Pour 35,5 ans, le test vérifie que le message demande un nombre entier d'années.
- [ ] Le test vérifie en base la valeur exacte des trois décimales acceptées.
- [ ] Le test échoue si une valeur non numérique ou un âge décimal est volontairement accepté.
- [ ] Le test échoue si le poids, la taille ou la VMA est volontairement arrondi.
- [ ] Le nom du test contient `CASE_AUTH_66`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
