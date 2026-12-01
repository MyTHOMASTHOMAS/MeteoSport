# CASE-AUTH-11 — Aucune fonction accessible sans session

**Spécification :** `SPEC-AUTH-02`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Toute utilisation de l'application exige un compte authentifié (`R-16`).
Si cette règle casse, une personne sans compte peut utiliser l'application ou lire
des données. La liste des accès publics est fixée ici : une fonction déclarée
publique par erreur doit faire échouer le test.

## Cas

```gherkin
Étant donné un compte "julien@exemple.re" avec une VMA de 17,3 km/h
Et un sentier de test "Sentier témoin 11"
Et un client qui n'a jamais ouvert de session
Quand il appelle chaque fonction du registre absente de la liste des accès publics
Alors chaque appel est refusé parce qu'aucune session n'est ouverte
Et aucune réponse ne contient de donnée du compte ou du sentier
Et les données enregistrées sont inchangées
Et les fonctions publiques du registre correspondent exactement à cette liste
```

## Données

| Élément | Valeur |
|---|---:|
| Accès publics liés au compte | inscription, connexion, demande et confirmation de réinitialisation |
| Accès publics techniques | état de session et sonde de disponibilité |
| Donnée témoin du compte | VMA de 17,3 km/h pour `julien@exemple.re` |
| Donnée témoin du référentiel | « Sentier témoin 11 » |
| Nombre total de fonctions | N, lu dans le registre |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Accès publics autorisés | 6 | 4 liés au compte + 2 techniques |
| Fonctions refusées | N − 6 | toutes les autres fonctions, y compris celles d'administration |
| Réponses contenant une donnée témoin | 0 | aucune consultation sans compte |
| Données enregistrées modifiées | 0 | chaque appel est refusé avant d'agir |

## Ce que ce cas ne vérifie pas

- le retour de l'interface vers la connexion ou l'inscription (`SPEC-AUTH-01`, cas limite 6 ; `SPEC-AUTH-02`, cas limite 2) : voir `P-14` dans le [sommaire](./sommaire.md) ;
- les CGU et la politique de confidentialité à l'inscription, affichées par l'interface et couvertes par `CASE-AUTH-49` et `CASE-AUTH-31` ;
- l'accès après une déconnexion ou une expiration, couvert par `CASE-AUTH-12` et `CASE-AUTH-14` ;
- les droits d'un utilisateur connecté sans rôle administrateur, couverts par `CASE-ADMIN-01` ;
- le fonctionnement des six accès publics ; leur liste reste à valider à la recette.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_11_aucune_fonction_accessible_sans_session`
**Fichier :** server/tests/tests-integration/auth/case-auth-11.test.ts

## Revue du test automatisé

- [ ] Le test parcourt le registre, y compris les fonctions d'administration.
- [ ] Le test contient sa propre liste des six accès publics, sans la déduire du niveau d'accès du registre.
- [ ] Le test vérifie que chaque refus est dû à l'absence de session, et pas à une demande mal formée ou à une donnée introuvable.
- [ ] Le test cherche les deux données témoins dans toutes les réponses.
- [ ] Le test compare les données enregistrées avant et après les appels.
- [ ] Le test échoue si la consultation du profil est volontairement déclarée publique.
- [ ] Le test échoue si le contrôle de session est volontairement supprimé d'une fonction.
- [ ] Le nom du test contient `CASE_AUTH_11`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
