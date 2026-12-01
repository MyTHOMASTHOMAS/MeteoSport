# CASE-ARCH-22 — Purge locale complète du stockage navigateur et des caches sur déconnexion, suppression ou 401

**Spécification :** `SPEC-ARCH-06`
**Critère d'acceptation :** `AC-3`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-004`, `ADR-006`, `ADR-011`

## Ce que ce cas protège

Sur un smartphone éventuellement partagé ou après suppression de compte (`REQ-015`, `REQ-019`, `SPEC-AUTH-02` AC-7, `SPEC-AUTH-10` AC-5), aucune donnée personnelle ni trace applicative ne doit subsister dans le navigateur après déconnexion, suppression de compte ou réception d'une réponse `401` (hors `POST /api/auth/connexion` qui retourne `403` ou ne déclenche pas de purge boucle). Sur un second appareil resté connecté, dès sa prochaine requête authentifiée (`401`), la purge locale `purgerDonneesLocales()` doit s'exécuter intégralement.

## Cas

```gherkin
Étant donné un utilisateur connecté sur deux contextes navigateur distincts (Appareil A et Appareil B) contenant chacun des entrées témoins en mémoire, stockage et caches
Quand l'utilisateur se déconnecte ou supprime son compte depuis l'Appareil A
Alors le serveur émet l'en-tête "Clear-Site-Data: \"cache\"" et l'Appareil A exécute "purgerDonneesLocales()", vidant "localStorage", "sessionStorage", "indexedDB" et les caches Service Worker
Et lorsque l'Appareil B effectue son action suivante, il reçoit HTTP 401, déclenche sa propre purge locale complète et revient à l'écran de connexion (aucun cookie ni donnée personnelle résiduelle)
```

## Données

| Élément | Valeur |
|---|---:|
| Mécanismes testés | `purgerDonneesLocales()`, en-tête `Clear-Site-Data: "cache"`, intercepteur `401` (hors `POST /api/auth/connexion`) |
| Stockages inspectés (`page.evaluate`) | `localStorage.length`, `sessionStorage.length`, `indexedDB.databases()`, `caches.keys()`, `document.cookie`, contextes Playwright |
| Couverture multi-appareils | Deux contextes Playwright indépendants (`contextA`, `contextB`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Clés résiduelles (`localStorage`, `sessionStorage`, `indexedDB`, caches) | `0` | Inspection post-purge sur Appareil A puis Appareil B |
| En-tête `Clear-Site-Data` à la déconnexion/suppression | `"cache"` | Contrôle d'en-tête HTTP (sans `"cookies"` pour compatibilité Playwright `ADR-006`) |

## Ce que ce cas ne vérifie pas

- La suppression en base PostgreSQL et la révocation de session serveur → `CASE-AUTH-52`, `CASE-AUTH-54` ;
- Le comportement hors connexion en mode avion → `CASE-ARCH-21`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_22_local_storage_and_cache_purge_on_logout_delete_401`
**Fichier :** `e2e/tests/arch/case-arch-22.spec.ts`

## Revue du test automatisé

- [ ] Le test vérifie le vidage de `localStorage`, `sessionStorage`, `indexedDB` et des caches Service Worker sur déconnexion et suppression.
- [ ] Le test vérifie l'exécution de la purge sur le second contexte Playwright lors du `401` suivant.
- [ ] Le test vérifie que l'en-tête `Clear-Site-Data` vaut `"cache"` et qu'aucun cookie non-`HttpOnly` résiduel ne contient de donnée personnelle (`document.cookie`).
- [ ] Le nom du test contient `CASE_ARCH_22`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

