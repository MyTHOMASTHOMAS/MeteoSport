# Signature de Domaine — `web/src/libs/`, `config/` & `services/` (Frontend N2–N3 : Connecteurs navigateur et client HTTP unique)

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Domaine :** `WEB-INFRA`  
**Couche DAG :** Étage 2B — N2 `libs/` ∥ `config/`, N3 `services/`  
**Peut importer :** `shared/`, N0–N1 ; `services/` → aussi `libs/`, `config/`  
**Peut être importé par :** N3 à N10 de `web/src/` selon la matrice (§5)  
**Référentiel :** [`signature.md`](./signature.md), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-01` étage 2B, `SPEC-ARCH-03`, `SPEC-ARCH-05`, `SPEC-ARCH-06`), [`comptes-profil.md`](../../specs/comptes-profil.md) (`SPEC-AUTH-02` AC-7, `SPEC-AUTH-10` AC-5), [`ADR-004`](../adr/ADR-004-securite-auth-rgpd.md), [`ADR-006`](../adr/ADR-006-frontend-pwa-cartographie.md), [`ADR-011`](../adr/ADR-011-strategie-tests-tdd.md).

---

## 1. Contexte, Rôle & Principes Directeurs

`web/src/libs/` détient le **monopole des effets de bord du navigateur** : `fetch`, `import.meta.env`, stockage local et caches, état du réseau, téléchargement d'un fichier, initialisation de Leaflet, Service Worker et invite d'installation. `web/src/config/` déclare les schémas et constantes de configuration du frontend, sans I/O. `web/src/services/` réunit les deux : validation de l'environnement au démarrage, **client HTTP unique**, état de connectivité et installation.

### 1.1 Principes d'Ingénierie & Règles d'Or

1. **Monopole des API navigateur (`SPEC-ARCH-03` AC-4) :** `fetch`, `import.meta.env`, `localStorage`, `sessionStorage`, `indexedDB`, `document.cookie`, `caches`, `Blob` et `navigator.onLine` ne sont utilisés que dans `libs/`.
2. **`libs/` ∥ `config/` (`SPEC-ARCH-01` AC-3) :** aucun import mutuel ; seul `services/` (et `app/`) les réunit.
3. **Un seul client HTTP (`ADR-006`) :** tous les appels à l'API passent par `api-client.service.ts`, qui décide de la purge sur `401`, de l'écran hors connexion sur échec de transport (absence de réponse) et du message « service indisponible » sur `502` / `504` ou sur délai dépassé.
4. **Aucune donnée personnelle sur l'appareil (`ADR-006` décision 2) :** rien n'est écrit dans le stockage du navigateur ; la purge sert de filet de sécurité.
5. **Zéro JSX (`SPEC-ARCH-01` AC-3) :** aucun fichier de ces trois couches ne contient de composant.

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Micro)

### 2.1 Positionnement dans le DAG Macro

```text
                 ┌───────────────────────────────┐
                 │ shared/ · N0 constants/types · N1 utils │
                 └───────────────▲───────────────┘
            ┌────────────────────┴────────────────────┐
     ┌──────┴───────┐                          ┌──────┴───────┐
     │  libs/ (N2)  │      ✗ aucun import ✗    │ config/ (N2) │
     │ API navig.   │                          │ Zod, consts  │
     └──────▲───────┘                          └──────▲───────┘
            └────────────────────┬────────────────────┘
                     ┌───────────┴───────────┐
                     │   services/ (N3)      │  client HTTP unique, connectivité,
                     └───────────▲───────────┘  configuration, installation
                     ┌───────────┴───────────┐
                     │ api ∥ stores (N4) → … │
                     └───────────────────────┘
```

### 2.2 Micro-DAG Intra-Couche (Ordre Topologique Strict)

$$(\text{libs} \parallel \text{config}) \prec \text{services}$$

Au sein de `libs/`, chaque sous-dossier est une feuille. Au sein de `services/` : $\text{config.service} \prec \text{connectivity.service} \prec \text{api-client.service}$, et `installation.service` est indépendant.

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Schéma d'Arbre de Scène

```text
web/src/
├── libs/
│   ├── env/env-reader.lib.ts                       # [WEB-LIB-001] Lecture brute d'import.meta.env
│   ├── http/fetch-transport.lib.ts                 # [WEB-LIB-002] Appel fetch brut
│   ├── storage/local-data-purge.lib.ts             # [WEB-LIB-003] purgerDonneesLocales() et redirection
│   ├── network/network-status.lib.ts               # [WEB-LIB-004] navigator.onLine et évènements réseau
│   ├── download/file-download.lib.ts               # [WEB-LIB-005] Téléchargement d'un fichier (Blob), .gpx et export JSON
│   ├── map/leaflet-setup.lib.ts                    # [WEB-LIB-006] Initialisation de Leaflet
│   ├── pwa/service-worker-registration.lib.ts      # [WEB-LIB-007] Enregistrement du Service Worker
│   └── pwa/install-prompt.lib.ts                   # [WEB-LIB-008] Invite d'installation
├── config/
│   ├── env.config.ts                               # [WEB-CFG-001] Schéma des variables Vite
│   └── http.config.ts                              # [WEB-CFG-002] Constantes du client HTTP
└── services/
    ├── config.service.ts                           # [WEB-SVC-001] Configuration validée au démarrage
    ├── connectivity.service.ts                     # [WEB-SVC-002] État de connectivité observable, réessayer()
    ├── api-client.service.ts                       # [WEB-SVC-003] Client HTTP unique
    └── installation.service.ts                     # [WEB-SVC-004] Service Worker et installation
```

### 3.2 Tableau Normalisé des Fichiers du Module

<!-- SIGNATURE-INVENTORY-START -->
| fileId | filepath | file description |
| :--- | :--- | :--- |
| WEB-LIB-001 | web/src/libs/env/env-reader.lib.ts | Seul accès à `import.meta.env` : renvoie les valeurs brutes au service de configuration. |
| WEB-LIB-002 | web/src/libs/http/fetch-transport.lib.ts | Appel `fetch` brut vers l'API (cookie de même origine), distinguant une réponse reçue d'une absence de réponse. |
| WEB-LIB-003 | web/src/libs/storage/local-data-purge.lib.ts | `purgerDonneesLocales()` : vide `localStorage` et `sessionStorage`, supprime les bases IndexedDB et les caches sauf le précache de la coquille, supprime aussi les cookies lisibles par script (le cookie de session `HttpOnly` est expiré côté serveur), puis redirige vers l'écran de connexion avec le motif en paramètre d'URL (chemin dans `WEB-CST-001`, libellé « session expirée » dans `WEB-CST-002`). |
| WEB-LIB-004 | web/src/libs/network/network-status.lib.ts | Lecture de `navigator.onLine` (simple indice) et abonnement aux évènements `online` / `offline`. |
| WEB-LIB-005 | web/src/libs/download/file-download.lib.ts | Remise d'un fichier reçu (`Blob`) au navigateur sous son nom, pour tout fichier remis : le `.gpx` et l'export JSON des données personnelles. |
| WEB-LIB-006 | web/src/libs/map/leaflet-setup.lib.ts | Initialisation de Leaflet indépendante de React : icônes de marqueur importées explicitement, options d'une couche de tuiles. |
| WEB-LIB-007 | web/src/libs/pwa/service-worker-registration.lib.ts | Enregistrement du Service Worker généré par `vite-plugin-pwa` (coquille seule). |
| WEB-LIB-008 | web/src/libs/pwa/install-prompt.lib.ts | Capture de l'évènement `beforeinstallprompt` et déclenchement de l'invite d'installation. |
| WEB-CFG-001 | web/src/config/env.config.ts | Schéma Zod des variables d'environnement Vite du frontend. |
| WEB-CFG-002 | web/src/config/http.config.ts | Constantes du client HTTP : préfixe `/api`, délai maximal, statuts traités comme « service indisponible » (`502`, `504`). |
| WEB-SVC-001 | web/src/services/config.service.ts | Validation de l'environnement au démarrage (lecture de `libs/env` + schéma de `config/`), configuration figée injectée par `app/main.tsx`. |
| WEB-SVC-002 | web/src/services/connectivity.service.ts | État de connectivité (en ligne, hors connexion, service indisponible), mis à jour par le client HTTP et les évènements réseau. Expose un abonnement minimal (`subscribe` / `getSnapshot`) lu par `useSyncExternalStore` (aucune dépendance à `stores/`) et l'action `réessayer()` : relance de l'appel ; l'évènement `online` relance le chargement. |
| WEB-SVC-003 | web/src/services/api-client.service.ts | Client HTTP unique : applique le schéma de `shared/` que lui passe l'`api/` (une seule validation), purge locale sur `401`, hors connexion sur échec de transport seul, service indisponible sur `502` / `504` et, sous un échec distinct, sur délai dépassé. Une réponse fichier est un `Blob` non validé, l'export JSON étant validé par `SHD-SCH-004` avant remise. |
| WEB-SVC-004 | web/src/services/installation.service.ts | Enregistrement du Service Worker et état de l'invite d'installation sur l'écran d'accueil. Expose un abonnement minimal (`subscribe` / `getSnapshot`) lu par `useSyncExternalStore` (aucune dépendance à `stores/`). |
<!-- SIGNATURE-INVENTORY-END -->

---

## 4. Spécifications Extérieures des Contrats & Rôles

- **Purge sur `401` :** toute réponse `401` déclenche `purgerDonneesLocales()` (stockage, caches, cookies lisibles par script, puis redirection vers la connexion avec le motif « session expirée »), y compris une session expirée ou un compte supprimé depuis un autre appareil (`SPEC-AUTH-10` AC-5). Le backend doit donc réserver `401` à l'absence de session (revue de cohérence, point A-11), et `GET /api/session` ne renvoie jamais `401`.
- **Écran hors connexion :** déclenché par un échec de transport (absence de réponse), pas par `navigator.onLine` seul, qui reste vrai sur un Wi-Fi sans Internet. Un délai dépassé n'est pas une absence de connexion : il donne un échec distinct, affiché comme « service indisponible ». « Réessayer » relance l'appel (`réessayer()`) et l'évènement `online` relance le chargement (`ADR-006`).
- **Abonnement sans `stores/` :** `connectivity.service.ts` et `installation.service.ts` (N3) ne peuvent pas importer la fabrique de `stores/` (N4) ; chacun expose un abonnement minimal (`subscribe` / `getSnapshot`) que les hooks lisent par `useSyncExternalStore`.
- **Réponses fichier :** `api-client.service.ts` ne valide pas un `Blob` (`.gpx`, export JSON). `file-download.lib.ts` est la seule remise d'un fichier au navigateur.
- **Service Worker :** `vite-plugin-pwa` en mode `generateSW` produit le Service Worker au build ; il ne précharge que la coquille et n'intercepte ni `/api` ni les tuiles. Aucun fichier `web/src/app/sw.ts` n'est donc écrit. Si l'équipe passe en mode `injectManifest`, ce fichier sera ajouté sous `@pendingAudit` puis à [`signature-web-src.md`](./signature-web-src.md).
- **Carte :** `leaflet-setup.lib.ts` encapsule ce qui dépend de Leaflet sans React. Les composants `react-leaflet` (JSX) vivent dans `components/features/` : c'est la seule bibliothèque navigateur utilisée hors de `libs/`, parce que `libs/` ne peut pas contenir de JSX. À valider par l'équipe comme exception à `SPEC-ARCH-03`.
- **Peu de variables Vite :** le frontend appelle l'API par le chemin relatif `/api` (proxy Nginx, `ADR-001`) ; `env.config.ts` existe surtout pour garder la symétrie avec le backend exigée par `SPEC-ARCH-05`.
- **Tests de composant :** le client HTTP et `purgerDonneesLocales()` sont les cibles des tests de composant (`ADR-011` point 1 : `401` → purge, erreur réseau → écran d'indisponibilité, `502` / `504` → service indisponible).

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`libs/` (N2)** | `shared/`, N0–N1, `leaflet`, `virtual:pwa-register` | `config/`, N3 à N10, JSX, logique métier | `services/`, `hooks/` (N5), `components/features/` (N7), `app/` | `CASE-ARCH-03`, `CASE-ARCH-11`, `CASE-ARCH-12` |
| **`config/` (N2)** | `shared/`, N0–N1, `zod` | `libs/`, N3 à N10, JSX, I/O, `import.meta.env` | `services/`, `app/` | `CASE-ARCH-03`, `CASE-ARCH-12` |
| **`services/` (N3)** | `shared/`, N0–N2 | N4 à N10, JSX | `api/`, `stores/` (N4) et au-delà | `CASE-ARCH-03` |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice de Traçabilité

| ID Fichier | Specs couvertes | ADRs liés | CASEs associés |
| :--- | :--- | :--- | :--- |
| `WEB-LIB-001` | `SPEC-ARCH-03` AC-4, `SPEC-ARCH-05` | `ADR-006` | `CASE-ARCH-12` |
| `WEB-LIB-002` | `SPEC-ARCH-03` AC-4 | `ADR-006` | `CASE-ARCH-12` |
| `WEB-LIB-003` | `SPEC-ARCH-06` AC-3, `SPEC-AUTH-02` AC-7, `SPEC-AUTH-10` AC-5 | `ADR-006` | `CASE-ARCH-22`, `CASE-AUTH-52`, `CASE-AUTH-54` |
| `WEB-LIB-004` | `SPEC-ARCH-06` AC-2, `REQ-109` | `ADR-006` | `CASE-ARCH-21` |
| `WEB-LIB-005` | `SPEC-GPX-02`, `SPEC-AUTH-09` | `ADR-010`, `ADR-004` | `CASE-GPX-07..15`, `CASE-AUTH-41..44` |
| `WEB-LIB-006` | `SPEC-ARCH-06` | `ADR-006` | `CASE-ARCH-20` |
| `WEB-LIB-007..008` | `SPEC-ARCH-06` AC-1, `REQ-101` | `ADR-006` | `CASE-ARCH-20` |
| `WEB-CFG-001..002` | `SPEC-ARCH-05` | `ADR-006` | `CASE-ARCH-16` |
| `WEB-SVC-001` | `SPEC-ARCH-04`, `SPEC-ARCH-05` | `ADR-006` | `CASE-ARCH-13` |
| `WEB-SVC-002` | `SPEC-ARCH-06` AC-2, `REQ-109` | `ADR-006` | `CASE-ARCH-21` |
| `WEB-SVC-003` | `SPEC-ARCH-06`, `SPEC-AUTH-10` AC-5 | `ADR-004`, `ADR-006`, `ADR-011` | `CASE-ARCH-21`, `CASE-ARCH-22` |
| `WEB-SVC-004` | `SPEC-ARCH-06` AC-1, `REQ-101` | `ADR-006` | `CASE-ARCH-20` |

### 6.2 Sceau Formel d'Attestation

Ce document fixe l'inventaire cible des connecteurs et services du frontend : 14 fichiers (`WEB-LIB-001..008`, `WEB-CFG-001..002`, `WEB-SVC-001..004`). Le code n'existe pas encore. Le monopole des API navigateur (`CASE-ARCH-12`), l'isolation `libs/` ∥ `config/` (`CASE-ARCH-11`) et la purge locale (`CASE-ARCH-22`) seront vérifiés dès la création des fichiers.

*Document proposé pour l'infrastructure du frontend (`web/src/libs/`, `config/`, `services/`), en attente de validation collégiale.*
