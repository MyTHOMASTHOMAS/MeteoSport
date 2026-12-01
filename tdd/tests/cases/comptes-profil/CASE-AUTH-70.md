# CASE-AUTH-70 — Réinitialisation complète, du courriel reçu à la connexion

**Spécification :** `SPEC-AUTH-03`
**Critère d'acceptation :** aucun AC dédié ; scénario « Réinitialisation réussie » (et `ADR-011`, point 13)
**Type :** acceptation
**Niveau de risque :** critique

## Ce que ce cas protège

Un utilisateur qui a oublié son mot de passe peut retrouver seul l'accès à son
compte (`REQ-015`). Chaque partie peut fonctionner séparément alors que le parcours
est cassé : courriel non envoyé, lien vers une mauvaise adresse ou page qui
n'utilise pas le lien reçu. Le lien doit aussi fonctionner sur un autre appareil
que celui de la demande.

## Cas

```gherkin
Étant donné l'application et Mailpit démarrés en local
Et un compte non bloqué "julien@exemple.re" avec le mot de passe "Sentier-2026"
Et aucun courriel pour cette adresse dans Mailpit
Et les navigateurs A et B, sans session ni donnée enregistrée
Quand l'utilisateur ouvre « Mot de passe oublié » depuis l'écran de connexion de A
Et il demande un lien pour "julien@exemple.re"
Alors la confirmation de la demande s'affiche sur A
Et Mailpit reçoit un seul courriel pour "julien@exemple.re"
Quand il ouvre dans B le lien contenu dans ce courriel
Alors la page du nouveau mot de passe de l'application s'affiche
Quand il enregistre "Lagon-2027" sur cette page
Alors la réussite est indiquée
Quand il se connecte avec "Lagon-2027" depuis l'écran de connexion de B
Alors il accède à l'application avec le compte "julien@exemple.re"
```

## Données

| Élément | Valeur |
|---|---:|
| Identifiant | `julien@exemple.re` |
| Ancien mot de passe | `Sentier-2026` (12 caractères) |
| Nouveau mot de passe | `Lagon-2027` (10 caractères) |
| Navigateur A | demande du lien |
| Navigateur B | ouverture du lien et connexion, sans donnée de A |
| Réception du courriel | Mailpit, lu par son API HTTP |
| Durée de validité du lien | valeur des paramètres (30 minutes proposées, à valider à la recette) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Courriels reçus pour `julien@exemple.re` | 1 | 0 au départ + 1 demande |
| Liens de réinitialisation dans le courriel | 1 | 1 demande × 1 lien |
| Adresse du lien | adresse de l'application testée | le lien mène à la page du nouveau mot de passe |
| Données partagées entre A et B | 0 | seul le lien du courriel passe de A à B |
| Connexion dans B avec `Lagon-2027` | acceptée | mot de passe enregistré avec le lien |

## Ce que ce cas ne vérifie pas

- le refus de l'ancien mot de passe, couvert par `CASE-AUTH-15` ;
- une adresse inconnue, un envoi en échec et la réponse sans attendre l'envoi, couverts par `CASE-AUTH-16` ;
- un lien expiré, déjà utilisé ou remplacé, couvert par `CASE-AUTH-17` et `CASE-AUTH-18` ;
- la levée du blocage, couverte par `CASE-AUTH-19` ;
- un nouveau mot de passe non conforme, couvert par `CASE-AUTH-64` ;
- l'envoi par un service de courriel réel : Mailpit reçoit les messages sans les transmettre ;
- les navigateurs autres que Chromium ;
- la formulation exacte du courriel et des messages affichés.

---

## Test automatisé

**Nom attendu :**
`test_CASE_AUTH_70_reinitialisation_complete_par_courriel`
**Fichier :** e2e/tests/auth/case-auth-70.spec.ts

## Revue du test automatisé

- [ ] Le test utilise les images compilées, Chromium et Mailpit, sans simuler l'API ni l'envoi du courriel.
- [ ] Le test prépare le compte avant le parcours et vérifie que Mailpit ne contient aucun courriel pour cette adresse.
- [ ] Le test demande le lien depuis l'interface, sans appeler directement l'API de l'application.
- [ ] Le test attend l'arrivée du courriel avec une durée maximale, sans pause fixe.
- [ ] Le test récupère le lien dans Mailpit, et pas dans la base ou les journaux, puis l'ouvre sans le modifier.
- [ ] Le test vérifie que le lien mène à l'application testée.
- [ ] Le test utilise deux contextes Playwright isolés pour A et B.
- [ ] Le test enregistre le nouveau mot de passe et se connecte depuis l'interface de B.
- [ ] Après la connexion, le test vérifie que le compte connecté est `julien@exemple.re`.
- [ ] Le test échoue si l'envoi du courriel est volontairement supprimé du code.
- [ ] Le test échoue si le lien contient volontairement une mauvaise adresse ou dépend des données du navigateur A.
- [ ] Le test échoue si la page du nouveau mot de passe ignore volontairement le lien reçu.
- [ ] Le nom du test contient `CASE_AUTH_70`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** <à renseigner>
**Remarques :** <à renseigner>
