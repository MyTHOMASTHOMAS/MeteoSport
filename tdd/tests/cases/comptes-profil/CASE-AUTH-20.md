# CASE-AUTH-20 — Mots de passe conservés sous forme non réversible

**Spécification :** `SPEC-AUTH-04`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Aucun mot de passe ne doit pouvoir être retrouvé à partir des données
enregistrées (`REQ-114`). Si cette règle casse, une fuite de la base donne accès
aux comptes, et peut-être aux autres services où le même mot de passe est utilisé.
Les trois moyens d'enregistrer un mot de passe doivent respecter cette règle.

## Cas

```gherkin
Étant donné Julien et Sarah, inscrits avec le même mot de passe "Sentier-2026"
Quand on lit les valeurs enregistrées pour leurs mots de passe
Alors les deux valeurs commencent par "$argon2id$" et sont différentes
Quand Julien choisit "Lagon-2027" par réinitialisation
Et qu'il change ensuite ce mot de passe pour "Volcan-2028" depuis son profil
Alors la valeur enregistrée après chaque opération commence par "$argon2id$"
Et elle est différente de toutes les valeurs précédentes
Et aucun des trois mots de passe n'apparaît en clair dans la base, après chaque opération
```

## Données

| Élément | Valeur |
|---|---:|
| Comptes | `julien@exemple.re` et `sarah@exemple.re` |
| Mot de passe des deux inscriptions | `Sentier-2026` (12 caractères) |
| Mot de passe choisi par réinitialisation | `Lagon-2027` (10 caractères) |
| Mot de passe choisi depuis le profil | `Volcan-2028` (11 caractères) |
| Début attendu de chaque valeur enregistrée | `$argon2id$` (`ADR-004`, `ADR-011`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Valeurs lues | 4 | 2 inscriptions + 1 réinitialisation + 1 changement |
| Valeurs commençant par `$argon2id$` | 4 sur 4 | une par mot de passe enregistré |
| Valeurs différentes | 4 sur 4 | le même mot de passe donne deux valeurs différentes |
| Mots de passe en clair dans la base | 0 | 3 mots de passe cherchés dans toutes les tables |

## Ce que ce cas ne vérifie pas

- les affichages et les journaux, couverts par `CASE-AUTH-25` ;
- le contenu de l'export, couvert par `CASE-AUTH-42` ;
- les mots de passe acceptés après une réinitialisation ou un changement, couverts par `CASE-AUTH-15` et `CASE-AUTH-55` ;
- les réglages d'Argon2id, choisis dans `ADR-004` et à ajuster selon le poste de démonstration ;
- la protection des sauvegardes, que la démonstration ne prévoit pas (`ADR-004`).

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_20_mots_de_passe_conserves_non_reversibles`
**Fichier :** server/tests/tests-integration/auth/case-auth-20.test.ts

## Revue du test automatisé

- [ ] Le test crée les comptes et change les mots de passe avec les fonctions de l'application, sans écrire en base.
- [ ] Le test lit la valeur enregistrée après chaque opération.
- [ ] Le test utilise le même mot de passe pour les deux inscriptions.
- [ ] Le test cherche les trois mots de passe dans toutes les tables, y compris celle des sessions.
- [ ] Le test échoue si un mot de passe est volontairement enregistré en clair par l'une des trois fonctions.
- [ ] Le test échoue si le hachage est volontairement remplacé par un calcul qui donne toujours la même valeur.
- [ ] Le nom du test contient `CASE_AUTH_20`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
