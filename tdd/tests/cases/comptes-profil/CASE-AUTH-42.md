# CASE-AUTH-42 — Aucun mot de passe ni secret dans l'export

**Spécification :** `SPEC-AUTH-09`
**Critère d'acceptation :** `AC-2`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

L'export est un fichier que l'utilisateur peut garder ou transmettre. Il ne
doit jamais contenir son mot de passe (`REQ-019`, `REQ-114`). Son haché, le jeton de
réinitialisation et l'identifiant de session sont aussi interdits (`ADR-004`,
`ADR-011`). Si cette règle casse, une personne qui obtient le fichier peut tenter
d'accéder au compte.

## Cas

```gherkin
Étant donné "julien@exemple.re", inscrit avec le mot de passe "Sentier-2026"
Quand il change ce mot de passe pour "Lagon-2027" depuis son profil
Et qu'il demande ensuite un lien de réinitialisation, sans l'utiliser
Et qu'il télécharge l'export de ses données
Alors l'export ne contient aucun des deux mots de passe ni de leurs hachés
Et il ne contient ni le jeton du lien, ni son empreinte, ni l'identifiant de session
Et il ne contient que les 11 informations prévues par la spec
```

## Données

| Élément | Valeur |
|---|---:|
| Compte | `julien@exemple.re`, avec ses quatre données de forme et son classement |
| Ancien mot de passe | `Sentier-2026` |
| Mot de passe actuel | `Lagon-2027` |
| Hachés cherchés | ceux des deux mots de passe, lus en base à chaque étape |
| Jeton cherché | jeton du lien reçu par courriel, encore valable et non utilisé |
| Empreinte cherchée | empreinte du jeton, lue en base |
| Identifiant de session cherché | celui du cookie utilisé pour l'export |
| Formes cherchées | texte brut et texte encodé pour une adresse web |
| Informations autorisées | les 11 informations de `CASE-AUTH-41` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Secrets cherchés | 7 | 2 mots de passe + 2 hachés + 1 jeton + 1 empreinte + 1 identifiant de session |
| Secrets trouvés dans l'export | 0 sur 7 | aucun n'est autorisé |
| Informations prévues dans l'export | 11 sur 11 | même liste que `CASE-AUTH-41` |
| Informations non prévues | 0 | tout champ non déclaré est retiré (`ADR-004`) |

## Ce que ce cas ne vérifie pas

- les valeurs et la mise à jour des 11 informations, couvertes par `CASE-AUTH-41` ;
- les mots de passe dans les autres réponses, les courriels et les journaux, couverts par `CASE-AUTH-25` ;
- la conservation des mots de passe en base, couverte par `CASE-AUTH-20` ;
- l'ajout éventuel d'autres données personnelles à l'export : la liste de 11 informations est conservée (décision `P-21` du [sommaire](./sommaire.md)) ; si elle change après la recette, il faudra mettre à jour cette fiche et `CASE-AUTH-41`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_42_export_sans_mot_de_passe_ni_secret`
**Fichier :** server/tests/tests-integration/auth/case-auth-42.test.ts

## Revue du test automatisé

- [ ] Le test change le mot de passe et demande le lien avec les fonctions de l'application.
- [ ] Le test lit les deux hachés réels, l'un avant et l'autre après le changement.
- [ ] Le test lit le jeton dans le courriel, son empreinte en base et l'identifiant de session dans le cookie.
- [ ] Le test vérifie que les sept valeurs cherchées ne sont pas vides et que le lien n'a pas été utilisé.
- [ ] Le test cherche les sept secrets dans tout le texte de l'export, en texte brut et encodés pour une adresse web.
- [ ] Le test compare tous les champs de l'export, y compris les sous-champs, à la liste autorisée.
- [ ] Le test vérifie que l'export contient les 11 informations prévues : un fichier vide ne prouverait rien.
- [ ] Le test échoue si le haché du mot de passe est volontairement ajouté à l'export, quel que soit le nom du champ.
- [ ] Le test échoue si un champ non prévu est volontairement ajouté à l'export.
- [ ] Le nom du test contient `CASE_AUTH_42`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
