# CASE-AUTH-78 — Mot de passe masqué par défaut pendant la saisie

**Spécification :** `SPEC-AUTH-04`
**Critère d'acceptation :** aucun AC dédié ; décision du 01/12/2026 (`P-16`), rattachée à `AC-6`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Un mot de passe est masqué quand l'utilisateur commence à le saisir. Seul
l'utilisateur peut l'afficher avec le bouton 👁. Si cette règle casse, une personne à
côté de lui peut lire son mot de passe. Garder ce bouton est une interprétation de
`REQ-114`, que le client doit valider à la recette.

## Cas

```gherkin
Étant donné les cinq écrans suivants, ouverts séparément :
  | écran                       | champs de mot de passe |
  | inscription                 | 1                      |
  | connexion                   | 1                      |
  | nouveau mot de passe        | 1                      |
  | changement depuis le profil | 2                      |
  | suppression du compte       | 1                      |
Quand "Sentier-2026" est saisi dans chacun des six champs
Alors les six champs sont masqués
Quand l'utilisateur active le bouton 👁 d'un champ
Alors seul ce champ affiche le mot de passe
Quand il active de nouveau ce bouton
Alors ce champ est masqué et sa valeur n'a pas changé
Quand il affiche de nouveau le mot de passe, quitte l'écran, puis le rouvre
Alors tous les champs de cet écran sont masqués et vides
```

## Données

| Élément | Valeur |
|---|---:|
| Mot de passe saisi | `Sentier-2026` (12 caractères) |
| Écrans | 5 : inscription, connexion, nouveau mot de passe, changement et suppression |
| Champs | 6 : 1 + 1 + 1 + 2 + 1 |
| Bouton | 👁, un par champ (`ECR-CPT-01`, `02`, `03` et `05`) |
| Statut de la décision | à faire valider par le client à la recette |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Champs masqués après la saisie | 6 sur 6 | aucun bouton 👁 n'a été activé |
| Champs affichés quand un bouton est activé | 1 | seul le champ de ce bouton est affiché |
| Champs masqués après une nouvelle activation du même bouton | 6 sur 6 | vérifié séparément pour chaque champ |
| Champs masqués et vides à la réouverture | 6 sur 6 | l'affichage et la saisie ne sont pas conservés |

## Ce que ce cas ne vérifie pas

- les mots de passe dans les réponses, les courriels et les journaux, couverts par `CASE-AUTH-25` ;
- l'absence de la saisie dans le stockage du navigateur à l'inscription, couverte par `CASE-AUTH-63` ;
- la longueur minimale, couverte par `CASE-AUTH-24` et `CASE-AUTH-57` ;
- le gestionnaire de mots de passe du navigateur, hors du périmètre de l'application ;
- l'apparence du bouton.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_78_mot_de_passe_masque_par_defaut`
**Fichier :** web/tests/tests-composants/auth/case-auth-78.test.tsx

## Revue du test automatisé

- [ ] Le test ouvre les cinq écrans et trouve exactement six champs de mot de passe.
- [ ] Le test vérifie que chaque champ est masqué avant et après la saisie, sans utiliser le bouton 👁.
- [ ] Le test essaie séparément le bouton de chacun des six champs.
- [ ] Sur l'écran de changement, le test vérifie que le bouton d'un champ ne change pas l'autre.
- [ ] Le test vérifie que masquer de nouveau le champ ne change pas sa valeur.
- [ ] Pour chaque champ, le test quitte l'écran lorsque le mot de passe est visible, puis le rouvre.
- [ ] Le test échoue si un champ est volontairement affiché en clair à l'ouverture.
- [ ] Le test échoue si un bouton affiche volontairement un autre champ ou si l'affichage est conservé à la réouverture.
- [ ] Le nom du test contient `CASE_AUTH_78`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
