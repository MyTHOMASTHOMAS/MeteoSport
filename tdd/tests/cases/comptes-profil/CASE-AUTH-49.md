# CASE-AUTH-49 — CGU consultables à l'inscription sans perte de saisie

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** `AC-9`
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Le visiteur peut lire les CGU avant de les accepter (`REQ-020`), puis
reprendre son inscription sans ressaisir ses informations. Conserver la saisie est
un choix de l'équipe. Si cette règle casse, lire les CGU oblige à recommencer ou
peut valoir acceptation par erreur.

## Cas

```gherkin
Étant donné un visiteur sans session à l'étape des CGU de l'inscription
Et l'identifiant "julien@exemple.re" et le mot de passe "Sentier-2026" déjà saisis
Et l'attestation « 15 ans ou plus » cochée
Et l'acceptation des CGU non cochée
Quand il ouvre les conditions d'utilisation
Alors le texte des CGU s'affiche sans demander de connexion
Quand il revient à l'inscription
Alors il retrouve l'étape des CGU
Et l'attestation est toujours cochée
Et l'acceptation des CGU n'est toujours pas cochée
Et l'identifiant et le mot de passe saisis sont conservés
```

## Données

| Élément | Valeur |
|---|---:|
| Identifiant | `julien@exemple.re` |
| Mot de passe | `Sentier-2026` (12 caractères) |
| Attestation « 15 ans ou plus » | cochée |
| Acceptation des CGU | non cochée |
| Étape au moment de la lecture | étape des CGU (2 sur 4 dans `ECR-CPT-01`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Étape au retour | étape des CGU | étape quittée pour lire le document |
| Éléments inchangés | 4 sur 4 | identifiant, mot de passe, attestation et acceptation |
| Acceptation des CGU | non cochée | lire les CGU ne vaut pas acceptation |

## Ce que ce cas ne vérifie pas

- la politique de confidentialité, couverte par `CASE-AUTH-31` ;
- le contenu des CGU, couvert par `CASE-AUTH-07` ;
- l'abandon de l'inscription, couvert par `CASE-AUTH-63` ;
- la conservation de la saisie après un rechargement de la page, que la spec ne demande pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_49_lecture_cgu_sans_perte_de_saisie`
**Fichier :** web/tests/tests-composants/auth/case-auth-49.test.tsx

## Revue du test automatisé

- [ ] Le test remplit l'identifiant, le mot de passe et l'attestation avant d'ouvrir les CGU.
- [ ] Le test vérifie que les CGU s'affichent sans session.
- [ ] Le test utilise le bouton de retour proposé, sans recréer le formulaire.
- [ ] Le test revient à la première étape pour vérifier l'identifiant et le mot de passe.
- [ ] Le test vérifie que l'acceptation des CGU reste non cochée.
- [ ] Le test échoue si l'ouverture des CGU réinitialise volontairement le formulaire.
- [ ] Le nom du test contient `CASE_AUTH_49`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
