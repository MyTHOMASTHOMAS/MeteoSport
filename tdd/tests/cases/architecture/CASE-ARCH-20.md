# CASE-ARCH-20 — Ergonomie mobile-first sans défilement horizontal et installabilité PWA connectée (web/src/app/sw.ts sans /api/)

**Spécification :** `SPEC-ARCH-06`
**Critère d'acceptation :** `AC-1`
**Type :** acceptation
**Niveau de risque :** élevé
**ADR liés :** `ADR-001`, `ADR-006`, `ADR-011`

## Ce que ce cas protège

MeteoSport vise d'abord un usage sur smartphone depuis navigateur mobile (`REQ-101`, Contrainte 5) avec possibilité d'ajout à l'écran d'accueil via une approche PWA connectée (`vite-plugin-pwa` en mode `injectManifest`, manifeste Web App + `web/src/app/sw.ts`). Tous les écrans doivent tenir sur une largeur mobile standard (`360px`–`430px`) sans défilement horizontal parasite, et le précache du Service Worker doit contenir exclusivement les ressources statiques de l'interface — jamais aucune route `/api/`.

## Cas

```gherkin
Étant donné l'application complète démarrée via Docker Compose (images compilées Nginx + Express) et ouverte dans Playwright avec une fenêtre mobile (375 x 812)
Quand l'utilisateur parcourt les écrans principaux (connexion, recherche trail, verdict, pêche, comparateur, profil)
Alors la largeur totale du document ("scrollWidth") reste inférieure ou égale à la largeur de la fenêtre ("innerWidth") sur chaque écran (0 défilement horizontal parasite)
Et le manifeste Web App ("manifest.webmanifest") valide est servi avec ses icônes et métadonnées d'installation
Et le Service Worker ("web/src/app/sw.ts") s'enregistre et son précache ne contient aucune URL "/api/"
```

## Données

| Élément | Valeur |
|---|---:|
| Largeur mobile de référence | `375px` (`360px`–`430px`) |
| Artefacts PWA vérifiés | `manifest.webmanifest`, enregistrement Service Worker `web/src/app/sw.ts` |
| Politique de précache (`ADR-006`) | Coquille statique uniquement (`index.html`, JS/CSS, écran hors-ligne), `0` URL `/api/` |

## Résultat attendu, calculé à la main

| Grandeur | Valeur attendue | Calcul |
|---|---:|---|
| Écrans avec `scrollWidth > innerWidth` | `0` | Mesure DOM Playwright sur chaque route |
| URLs `/api/` trouvées dans les caches SW | `0` | Inspection `caches.keys()` / `cache.keys()` |

## Ce que ce cas ne vérifie pas

- Le basculement en mode avion sur l'écran `REQ-109` → `CASE-ARCH-21` ;
- La purge locale à la déconnexion / suppression → `CASE-ARCH-22` ;
- Les essais manuels complémentaires sur iOS Safari et Firefox → fiche de recette `ADR-011`.

---

## Test automatisé

**Nom attendu :**
`test_CASE_ARCH_20_mobile_responsive_and_pwa_installability`
**Fichier :** `e2e/tests/arch/case-arch-20.spec.ts`

## Revue du test automatisé

- [ ] Le test vérifie `document.documentElement.scrollWidth <= window.innerWidth` sur une fenêtre mobile (`375px`) sur les écrans principaux.
- [ ] Le test vérifie le manifeste Web App et l'activation du Service Worker sans erreur.
- [ ] Le test vérifie qu'aucune route `/api/` n'est présente dans les entrées du cache Service Worker.
- [ ] Le test échoue si un débordement horizontal apparaît ou si une URL `/api/` est pré-cachée.
- [ ] Le nom du test contient `CASE_ARCH_20`.
- [ ] Aucune assertion étrangère à ce cas n'a été ajoutée.

**Relu par :** *(à renseigner)*
**Remarques :** *(à renseigner)*

