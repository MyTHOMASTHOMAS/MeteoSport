# CASE-AUTH-51 — CGU en vigueur consultables depuis le compte

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** `AC-11`
**Type :** acceptation
**Niveau de risque :** modéré

## Ce que ce cas protège

Un utilisateur connecté peut relire à tout moment les CGU en vigueur
depuis son compte, par décision de l'équipe. Si cette règle casse, il ne peut plus
retrouver les conditions, l'avertissement et les limites de l'application après
son inscription.

## Cas

```gherkin
Étant donné un utilisateur connecté avec l'identifiant "julien@exemple.re"
Et la page de son compte ouverte
Quand il ouvre les conditions d'utilisation depuis cette page
Alors le texte des CGU en vigueur s'affiche
Et la version affichée est la version en vigueur de l'application
```

## Données

| Élément | Valeur |
|---|---:|
| Utilisateur connecté | `julien@exemple.re` |
| Point de départ | page du compte |
| Document ouvert | conditions d'utilisation |
| Version attendue | version en vigueur définie dans `shared/`, sans valeur recopiée dans le test |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Document affiché | CGU | document choisi par l'utilisateur |
| Version affichée | version en vigueur | même valeur que celle définie dans `shared/` |
| Accès depuis le compte | au moins 1 | un accès doit être proposé sur la page du compte |

## Ce que ce cas ne vérifie pas

- l'accès aux CGU pendant l'inscription, couvert par `CASE-AUTH-49` ;
- le contenu obligatoire des CGU, couvert par `CASE-AUTH-07` ;
- la politique de confidentialité depuis le compte, couverte par `CASE-AUTH-31` ;
- une nouvelle acceptation quand les CGU changent, que la spec ne demande pas.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_51_cgu_en_vigueur_depuis_le_compte`
**Fichier :** web/tests/tests-composants/auth/case-auth-51.test.tsx

## Revue du test automatisé

- [ ] Le test part de la page du compte d'un utilisateur connecté.
- [ ] Le test ouvre les CGU avec l'accès proposé sur cette page.
- [ ] Le test vérifie que le texte affiché est celui des CGU, et pas celui de la politique de confidentialité.
- [ ] Le test compare la version affichée à celle définie dans `shared/`, sans la recopier.
- [ ] Le test échoue si l'accès aux CGU est volontairement retiré de la page du compte.
- [ ] Le nom du test contient `CASE_AUTH_51`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
