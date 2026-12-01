# CASE-AUTH-75 — Champs du profil selon le consentement

**Spécification :** `SPEC-AUTH-05`
**Critère d'acceptation :** `AC-6` (interface) ; cas limites 2 et 8
**Type :** acceptation
**Niveau de risque :** élevé

## Ce que ce cas protège

Les champs de forme ne sont disponibles que si l'utilisateur a donné son
consentement (`REQ-018`, `R-13`). Si cette règle casse, il peut saisir des données
sans accord, ou ne plus pouvoir les remplir après l'avoir donné. Effacer ses données
ne doit pas rendre les champs indisponibles.

## Cas

```gherkin
Étant donné l'utilisateur connecté "julien@exemple.re", qui a refusé le consentement
Quand il ouvre son profil
Alors aucun des quatre champs de forme n'est disponible
Et un message l'invite à donner son consentement
Quand il donne son consentement depuis cet écran et que le serveur l'accepte
Alors les quatre champs sont modifiables
Quand il enregistre 35 ans, 70 kg, 175 cm et une VMA de 14 km/h
Et qu'il efface ensuite ces quatre données
Alors les quatre champs sont vides et toujours modifiables
Et aucune demande de retrait du consentement n'est envoyée
```

## Données

| Élément | Valeur |
|---|---:|
| Utilisateur connecté | `julien@exemple.re`, consentement refusé à l'inscription |
| Champs de forme | âge, poids, taille et VMA |
| Valeurs enregistrées, puis effacées | 35 ans, 70 kg, 175 cm, VMA de 14 km/h |
| Réponses du serveur | simulées : accord, enregistrement et effacement acceptés |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Champs disponibles sans consentement | 0 sur 4 | ils sont masqués ou désactivés |
| Champs modifiables après l'accord | 4 sur 4 | le consentement est en cours |
| Champs modifiables après l'effacement | 4 sur 4 | 4 − 0 : effacer ses données ne retire pas le consentement |
| Valeurs affichées dans les champs après l'effacement | 0 sur 4 | 4 − 4 effacées |
| Demandes de retrait du consentement | 0 | seul un retrait explicite retire le consentement |

## Ce que ce cas ne vérifie pas

- le refus du serveur sans consentement, couvert par `CASE-AUTH-28` ;
- l'enregistrement de l'accord et de sa date, couvert par `CASE-AUTH-32` ;
- le consentement conservé en base après l'effacement, couvert par `CASE-AUTH-65` ;
- l'accord jamais coché d'avance, couvert par `CASE-AUTH-27` ;
- le retrait explicite du consentement, couvert par `CASE-AUTH-29` et `CASE-AUTH-30`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_75_champs_du_profil_selon_le_consentement`
**Fichier :** web/tests/tests-composants/auth/case-auth-75.test.tsx

## Revue du test automatisé

- [ ] Avant l'accord, le test vérifie que chacun des quatre champs est masqué ou désactivé.
- [ ] Le test vérifie le message qui invite à donner son consentement.
- [ ] Le test donne l'accord avec l'action proposée à l'écran, sans modifier directement l'état de la page.
- [ ] Après l'accord, le test écrit réellement dans les quatre champs.
- [ ] Après l'effacement, le test vérifie que les champs sont vides et encore modifiables.
- [ ] Le test vérifie qu'aucune demande de retrait n'est envoyée.
- [ ] Le test échoue si un champ est volontairement disponible sans consentement ou indisponible après l'accord.
- [ ] Le test échoue si l'effacement des données rend volontairement les champs indisponibles.
- [ ] Le nom du test contient `CASE_AUTH_75`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
