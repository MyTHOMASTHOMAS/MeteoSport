# CASE-AUTH-73 — Identifiant en lecture seule dans le compte

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** `AC-10` ; cas limite 8
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

L'identifiant est affiché dans le compte, mais ne peut pas y être modifié,
par décision de l'équipe. Si cette règle casse, l'utilisateur croit pouvoir changer
son adresse alors que cette fonction n'existe pas en v1.

## Cas

```gherkin
Étant donné l'utilisateur connecté "julien@exemple.re"
Quand il ouvre la page de son compte
Alors l'identifiant "julien@exemple.re" est affiché
Et il ne figure dans aucun champ modifiable
Et aucune action ne propose de le modifier
Quand il ouvre le formulaire de modification du profil
Alors aucun champ ne permet de modifier l'identifiant
```

## Données

| Élément | Valeur |
|---|---:|
| Utilisateur connecté | `julien@exemple.re`, consentement accordé |
| Écrans vérifiés | page du compte et formulaire de modification du profil |
| Réponses du serveur | simulées |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Identifiant affiché sur la page du compte | `julien@exemple.re` | identifiant du compte connecté |
| Champs qui permettent de modifier l'identifiant | 0 | 0 sur chacun des 2 écrans |
| Actions qui proposent de le modifier | 0 | 0 sur chacun des 2 écrans |

## Ce que ce cas ne vérifie pas

- le refus de modifier l'identifiant côté serveur, couvert par `CASE-AUTH-50` ;
- la modification des données de forme, couverte par `CASE-AUTH-33` ;
- la suppression du compte pour changer d'adresse, couverte par `CASE-AUTH-45` et `CASE-AUTH-67`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_73_identifiant_en_lecture_seule_dans_le_compte`
**Fichier :** web/tests/tests-composants/auth/case-auth-73.test.tsx

## Revue du test automatisé

- [ ] Le test vérifie que l'identifiant est affiché : une page vide ne prouverait rien.
- [ ] Le test cherche l'identifiant dans tous les champs, y compris ceux désactivés ou en lecture seule.
- [ ] Le test vérifie les boutons et les liens de la page du compte et du formulaire du profil.
- [ ] Le test échoue si l'identifiant est volontairement affiché dans un champ modifiable.
- [ ] Le test échoue si une action de modification de l'identifiant est volontairement ajoutée.
- [ ] Le nom du test contient `CASE_AUTH_73`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
