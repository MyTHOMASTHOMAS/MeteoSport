# CASE-AUTH-80 — Décimales saisies avec une virgule ou un point

**Spécification :** `SPEC-AUTH-06`
**Critère d'acceptation :** aucun AC dédié ; cas limite 3 ; décision du 01/12/2026 (`P-19`)
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

L'utilisateur peut saisir une décimale avec une virgule ou un point, selon
le clavier de son téléphone. Si cette règle casse, une valeur valide est refusée ou
mal comprise, par exemple 135 au lieu de 13,5, et les calculs sont faux.

## Cas

```gherkin
Étant donné un utilisateur connecté, dont le consentement est en cours
Et un formulaire de profil avec 35 ans, 70 kg, 175 cm et une VMA de 14 km/h
Quand il enregistre séparément chacune des six saisies du tableau :
  | donnée | avec une virgule | avec un point | nombre envoyé |
  | poids  | 70,5             | 70.5          | 70.5          |
  | taille | 175,5            | 175.5         | 175.5         |
  | VMA    | 13,5             | 13.5          | 13.5          |
Alors aucune des six saisies n'affiche d'erreur
Et pour chacune, une seule demande est envoyée avec le nombre du tableau
Et les valeurs des autres données n'ont pas changé
```

## Données

| Élément | Valeur |
|---|---:|
| Utilisateur connecté | `julien@exemple.re`, consentement en cours |
| Profil avant chaque saisie | 35 ans, 70 kg, 175 cm, VMA de 14 km/h |
| Saisies | poids, taille et VMA, avec une virgule, puis avec un point |
| Réponses du serveur | simulées : enregistrement accepté |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Saisies acceptées | 6 sur 6 | 3 données × 2 écritures |
| Demandes envoyées | 6 | 6 saisies × 1 demande |
| Nombres différents envoyés | 3 | les deux écritures de chaque donnée donnent le même nombre |
| Nombres arrondis ou mal compris | 0 sur 6 | par exemple, 13,5 devient 13.5, et pas 13, 14 ou 135 |

## Ce que ce cas ne vérifie pas

- l'enregistrement exact des décimales et les formats refusés par le serveur, couverts par `CASE-AUTH-66` ;
- les valeurs hors plage, couvertes par `CASE-AUTH-34` ;
- l'âge, qui doit être un nombre entier, couvert par `CASE-AUTH-66` ;
- plusieurs séparateurs dans une même valeur et les séparateurs de milliers, que la spec ne définit pas ;
- la façon d'afficher la valeur après son enregistrement.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_80_decimales_avec_virgule_ou_point`
**Fichier :** web/tests/tests-composants/auth/case-auth-80.test.tsx

## Revue du test automatisé

- [ ] Le test rétablit le profil de départ avant chacune des six saisies.
- [ ] Le test écrit dans les champs du formulaire comme le ferait l'utilisateur, sans appeler directement la fonction de conversion.
- [ ] Le test vérifie que la valeur envoyée est un nombre, et pas un texte, et qu'elle est exactement celle attendue.
- [ ] Le test vérifie qu'aucun message d'erreur ne s'affiche et qu'une seule demande est envoyée pour chaque saisie.
- [ ] Le test vérifie que les autres données n'ont pas changé.
- [ ] Le test échoue si la virgule ou le point est volontairement refusé.
- [ ] Le test échoue si le séparateur est volontairement supprimé ou si la valeur est arrondie.
- [ ] Le nom du test contient `CASE_AUTH_80`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
