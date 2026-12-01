# CASE-AUTH-31 — Politique de confidentialité à l'inscription et depuis le compte

**Spécification :** `SPEC-AUTH-05`
**Critère d'acceptation :** `AC-5`
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

L'utilisateur peut lire la politique de confidentialité avant de choisir
s'il donne son consentement, puis à tout moment depuis son compte (`REQ-018`). Si
cette règle casse, il peut consentir sans savoir comment ses données sont utilisées.
Conserver la saisie pendant la lecture est un choix d'ergonomie de l'équipe.

## Cas

```gherkin
# À l'inscription
Étant donné un visiteur sans session à l'étape du consentement de l'inscription
Et les étapes précédentes remplies, sans choix de consentement
Quand il ouvre la politique de confidentialité
Alors la politique en vigueur s'affiche sans demander de connexion
Quand il revient à l'inscription
Alors il retrouve l'étape du consentement, toujours sans choix coché
Et l'identifiant, le mot de passe, l'attestation et l'acceptation des CGU sont conservés

# Depuis le compte
Étant donné l'utilisateur connecté "julien@exemple.re" sur la page de son compte
Quand il ouvre la politique de confidentialité
Alors la politique en vigueur s'affiche
```

## Données

| Élément | Valeur |
|---|---:|
| Saisie à l'inscription | `julien@exemple.re`, `Sentier-2026`, attestation et CGU cochées |
| Consentement pendant la lecture | aucun choix coché |
| Étape au moment de la lecture | étape du consentement (3 sur 4 dans `ECR-CPT-01`) |
| Point de départ du second parcours | page du compte de `julien@exemple.re` |
| Version attendue | version en vigueur définie dans `shared/`, sans valeur recopiée dans le test |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Accès à la politique | 2 sur 2 | 1 à l'inscription + 1 depuis le compte |
| Version affichée dans les deux parcours | version en vigueur | même valeur que celle définie dans `shared/` |
| Éléments inchangés au retour | 5 sur 5 | identifiant, mot de passe, attestation, CGU et absence de choix |
| Choix de consentement cochés au retour | 0 | lire la politique ne vaut pas accord |

## Ce que ce cas ne vérifie pas

- la consultation des CGU, couverte par `CASE-AUTH-49` et `CASE-AUTH-51` ;
- l'absence de choix pré-coché avant toute action, couverte par `CASE-AUTH-27` ;
- le contenu et la validité juridique de la politique, dont le modèle est à valider à la recette ;
- la conservation de la saisie après un rechargement de la page, que la spec ne demande pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_31_politique_consultable_inscription_et_compte`
**Fichier :** web/tests/tests-composants/auth/case-auth-31.test.tsx

## Revue du test automatisé

- [ ] Le test remplit les étapes précédentes et ne choisit rien pour le consentement.
- [ ] À l'inscription, le test ouvre la politique sans session, avec l'accès proposé à l'étape du consentement.
- [ ] Le test utilise le bouton de retour proposé, sans recréer le formulaire.
- [ ] Le test revient aux étapes précédentes pour vérifier toutes les valeurs saisies.
- [ ] Le test ouvre aussi la politique depuis la page du compte d'un utilisateur connecté.
- [ ] Dans les deux parcours, le test vérifie que le texte est celui de la politique, et pas celui des CGU.
- [ ] Le test compare la version affichée à celle définie dans `shared/`, sans la recopier.
- [ ] Le test échoue si l'un des deux accès est volontairement supprimé.
- [ ] Le test échoue si l'ouverture de la politique réinitialise volontairement la saisie ou coche un choix.
- [ ] Le nom du test contient `CASE_AUTH_31`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
