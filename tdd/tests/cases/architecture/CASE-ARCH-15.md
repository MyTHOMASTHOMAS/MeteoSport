# CASE-ARCH-15 — Normalisation et neutralité sécuritaire des réponses d'erreur HTTP API ({ message })

**Spécification :** `SPEC-ARCH-04`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-004`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

Toute erreur HTTP renvoyée par l'API Express 5 (`4xx` de validation Zod, `401` session absente, `403` refus d'accès/blocage/CSRF, `404` route `/api/*` inconnue, `500` exception asynchrone non capturée propagée par Express 5) doit impérativement retourner un JSON normalisé `{ message }` non vide, sans jamais divulguer de stacktrace, de requête SQL, de chemin système serveur, ni de secret (mot de passe, haché `$argon2id$`, identifiant de session).

## Cas

```gherkin
Étant donné l'application Express démarrée en test d'intégration
Quand des requêtes déclenchent respectivement une erreur de validation (400), une route inexistante ("/api/inconnue", 404), un refus d'accès/auth (401/403) et une exception asynchrone inattendue dans un contrôleur (500)
Alors chaque réponse HTTP retourne un corps JSON contenant une chaîne non vide "message"
Et aucun corps de réponse ne contient de stacktrace ("at ..."), de mot-clé SQL brut, de chemin de fichier serveur ni de mot de passe ou secret
```

## Données

| Élément | Valeur |
|---|---:|
| Scénarios d'erreur testés | `400` payload Zod invalide, `401`/`403` accès refusé, `404` route `/api/*` inexistante, `500` promesse rejetée |
| Format JSON attendu | `{ "message": "<chaîne non vide>" }` |
| Fuites interdites | Stacktrace (`Error:`, `\n    at `), SQL brut (`SELECT`/`INSERT`/`pg`), chemins absolus, mots de passe / secrets |
| Note linguistique (`SPEC-ARCH-04`) | Rédaction en français recommandée en revue sans contrôle automatisé de langue |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Réponses conformes au schéma `{ message }` | `100 %` | Validation JSON + `typeof body.message === 'string' && body.message.trim().length > 0` |
| Fuites techniques ou sensibles dans les réponses | `0` | Inspection motifs interdits sur les corps et en-têtes `4xx`/`5xx` |

## Ce que ce cas ne vérifie pas

- Les messages neutres métier d'authentification (connexion vs actions sensibles) → `CASE-AUTH-*` ;
- Le masquage `pino` + `redact` dans les journaux serveur → `CASE-AUTH-25` (`ADR-004`).

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_15_http_error_normalization_and_neutrality`
**Fichier :** `server/tests/tests-integration/arch/case-arch-15.test.ts`

## Revue du test automatisé

- [ ] Le test couvre des cas réels `400`, `401`/`403`, `404` et une erreur asynchrone `500` propagée nativement par Express 5.
- [ ] Le test vérifie le format JSON `{ message }` non vide et l'absence de stacktrace, requête SQL ou secret dans chaque réponse.
- [ ] Le test échoue si une erreur `500` renvoie du HTML Express par défaut ou expose la pile d'erreur.
- [ ] Le nom du test contient `CASE_ARCH_15`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

