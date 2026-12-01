# CASE-ARCH-12 — Cantonnement des API navigateur dans web/src/libs/ (exception explicite Service Worker web/src/app/sw.ts)

**Spécification :** `SPEC-ARCH-03`
**Critère d'acceptation :** `AC-4`
**Type :** acceptation
**Niveau de risque :** critique
**ADR liés :** `ADR-006`, `ADR-011`, `ADR-012`

## Ce que ce cas protège

Côté client React 19, la centralisation du client HTTP unique (gestion de session `GET /api/auth/session`, détection de sonde `/api/sante`, interception `401` et erreurs `502`/`504`) et de la purge exhaustive `purgerDonneesLocales()` (`SPEC-AUTH-02`/`10`) exige que nul composant, hook, store ou service n'appelle directement `fetch`, `import.meta.env`, `localStorage`, `sessionStorage`, `indexedDB`, `document.cookie`, `caches`, `Blob` ou `navigator.onLine`. Seul le Service Worker (`web/src/app/sw.ts` / `service-worker.ts`) bénéficie d'une exception strictement bornée à `fetch` et `caches` dans `ServiceWorkerGlobalScope`.

## Cas

```gherkin
Étant donné l'ensemble des fichiers sous "web/src/" hors "web/src/libs/"
Quand on recherche les accès directs à "fetch", "import.meta.env", "localStorage", "sessionStorage", "indexedDB", "document.cookie", "caches", "Blob" et "navigator.onLine"
Alors aucune occurrence n'apparaît dans "constants/", "types/", "utils/", "config/", "services/", "api/", "stores/", "hooks/", "components/", "layouts/", "pages/"
Et dans "web/src/app/", seuls "fetch" et "caches" sont autorisés exclusivement dans "web/src/app/sw.ts" (ou "web/src/app/service-worker.ts")
```

## Données

| Élément | Valeur |
|---|---:|
| APIs surveillées | `fetch`, `import.meta.env`, `localStorage`, `sessionStorage`, `indexedDB`, `document.cookie`, `caches`, `Blob`, `navigator.onLine` |
| Dossier autorisé | `web/src/libs/` |
| Exception stricte | `fetch` et `caches` uniquement dans `web/src/app/sw.ts` (ou `web/src/app/service-worker.ts`) |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Accès APIs navigateur hors `web/src/libs/` (et hors exception SW) | `0` | Scan AST des identifiants globaux et accès propriétés sous `web/src/` |

## Ce que ce cas ne vérifie pas

- La hiérarchie `N0..N10` de `web/src/` → `CASE-ARCH-03` ;
- L'absence d'URL `/api/` dans le précache du Service Worker et la purge effective → `CASE-ARCH-20`, `CASE-ARCH-22`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_12_web_libs_browser_api_confinement`
**Fichier :** `web/tests/tests-unitaires/arch/case-arch-12.test.ts`

## Revue du test automatisé

- [ ] Le test scanne tout `web/src/` à la recherche des 9 API navigateur listées (y compris préfixées `window.` ou `globalThis.`).
- [ ] Le test autorise `fetch` et `caches` dans `web/src/app/sw.ts` / `service-worker.ts` tout en y interdisant `localStorage`/`import.meta.env`.
- [ ] Le test échoue si un composant React, un hook ou `web/src/api/` appelle directement `fetch` ou `localStorage`.
- [ ] Le nom du test contient `CASE_ARCH_12`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

