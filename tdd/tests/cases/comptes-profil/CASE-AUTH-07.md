# CASE-AUTH-07 — Avertissement et clause de non-responsabilité dans les CGU

**Spécification :** `SPEC-AUTH-01`
**Critère d'acceptation :** `AC-7`
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Les CGU présentées à l'inscription préviennent que l'application est une
aide indicative et contiennent une clause de non-responsabilité en cas d'accident
(`REQ-020`, `R-14`). Si l'un de ces éléments disparaît, l'utilisateur accepte les
CGU sans avoir reçu les informations prévues.

## Cas

```gherkin
Étant donné un visiteur sans session à l'étape des CGU de l'inscription
Quand il ouvre les conditions d'utilisation depuis cette étape
Alors le document indique que l'application est une « aide à la décision indicative »
Et il indique qu'elle « ne remplace pas les bulletins officiels »
Et il contient une clause de non-responsabilité en cas d'accident
```

## Données

| Élément | Valeur |
|---|---:|
| Document ouvert | conditions d'utilisation |
| Accès | étape des CGU de l'inscription |
| Texte recherché 1 | « aide à la décision indicative » |
| Texte recherché 2 | « ne remplace pas les bulletins officiels » |
| Termes recherchés dans une même clause | « responsab » et « accident » |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Éléments de l'avertissement présents | 2 sur 2 | les deux textes cités dans `AC-7` |
| Clauses contenant les deux termes | au moins 1 | repère automatique, complété par une relecture du sens |

## Ce que ce cas ne vérifie pas

- la validité juridique et la rédaction finale des CGU, hors périmètre de la spec ;
- le sens de la clause : le test repère ses termes, puis une personne vérifie qu'elle exclut bien la responsabilité en cas d'accident ;
- l'obligation d'accepter les CGU, couverte par `CASE-AUTH-02` ;
- la conservation de la saisie pendant la lecture, couverte par `CASE-AUTH-49` ;
- l'accès aux CGU depuis le compte, couvert par `CASE-AUTH-51`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_07_cgu_avertissement_et_non_responsabilite`
**Fichier :** web/tests/tests-composants/auth/case-auth-07.test.tsx

## Revue du test automatisé

- [ ] Le test ouvre les CGU depuis l'inscription et ne lit pas directement la constante qui contient le texte.
- [ ] Le test cherche les éléments dans les CGU ouvertes, et pas dans l'encadré de l'étape d'inscription.
- [ ] Le test vérifie séparément les deux éléments de l'avertissement.
- [ ] Le test cherche « responsab » et « accident » dans une même clause, sans tenir compte des majuscules.
- [ ] La relecture confirme que cette clause exclut la responsabilité en cas d'accident.
- [ ] Le test échoue si l'un des trois éléments est volontairement supprimé des CGU.
- [ ] Le nom du test contient `CASE_AUTH_07`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
