# Signature de Domaine — `web/src/api/`, `stores/` & `hooks/` (Frontend N4–N5 : Appels typés, état en mémoire et logique réactive)

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Domaine :** `WEB-ETAT`  
**Couche DAG :** Étage 2B — N4 `api/` ∥ `stores/`, N5 `hooks/`  
**Peut importer :** `shared/`, N0–N3 ; `hooks/` → aussi N4 et les autres hooks  
**Peut être importé par :** N5 à N10 de `web/src/` selon la matrice (§5)  
**Référentiel :** [`signature.md`](./signature.md), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-01` étage 2B, `SPEC-ARCH-06`), [`ADR-006`](../adr/ADR-006-frontend-pwa-cartographie.md), specs de domaine (`AUTH`, `TRAIL`, `METEO`, `PECHE`, `COMP`, `GPX`, `ADMIN`).

---

## 1. Contexte, Rôle & Principes Directeurs

`web/src/api/` expose une fonction typée par route de l'API, appuyée sur le client HTTP unique. `web/src/stores/` garde l'état partagé entre écrans **en mémoire de la page** (compte connecté, profil, recherche en cours). `web/src/hooks/` relie appels, magasins et composants : chargement, envoi d'un formulaire, purge après déconnexion.

### 1.1 Principes d'Ingénierie & Règles d'Or

1. **Zéro JSX (`SPEC-ARCH-01` AC-3) :** ni `api/`, ni `stores/`, ni `hooks/` ne contiennent de composant.
2. **Tout passe par le client HTTP unique (`ADR-006`) :** aucune fonction de `api/` n'appelle `fetch` ; chacune passe au client le schéma de `shared/` de sa réponse et le client valide (une seule validation). Une réponse fichier (`.gpx`, export JSON) est un `Blob` non validé.
3. **État en mémoire seulement (`ADR-006` décision 2) :** aucun magasin n'écrit dans le stockage du navigateur. Recharger la page efface l'état.
4. **Pas de cycle `api/` ↔ `stores/` (`SPEC-ARCH-01` matrice N4) :** un appel ne met pas lui-même un magasin à jour ; c'est le hook qui enchaîne appel puis mise à jour.
5. **Aucun calcul métier :** les hooks n'évaluent ni verdict, ni fraîcheur, ni score ; ils affichent ce que renvoie l'API.

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Micro)

### 2.1 Positionnement dans le DAG Macro

```text
                ┌───────────────────────────────┐
                │      services/ (N3)           │  client HTTP unique, connectivité
                └───────────────▲───────────────┘
              ┌─────────────────┴─────────────────┐
       ┌──────┴───────┐                    ┌──────┴───────┐
       │  api/ (N4)   │      ✗ cycle ✗     │ stores/ (N4) │
       └──────▲───────┘                    └──────▲───────┘
              └─────────────────┬─────────────────┘
                ┌───────────────┴───────────────┐
                │        hooks/ (N5)            │
                └───────────────▲───────────────┘
                ┌───────────────┴───────────────┐
                │ components/ui (N6) → … → app  │
                └───────────────────────────────┘
```

### 2.2 Micro-DAG Intra-Couche (Ordre Topologique Strict)

$$(\text{api} \parallel \text{stores}) \prec \text{hooks}$$

Au sein de `stores/`, `create-store.store.ts` est importé par les autres magasins. Au sein de `hooks/`, `use-store.hook.ts` et `use-session.hook.ts` sont les seuls hooks importés par d'autres hooks.

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Schéma d'Arbre de Scène

```text
web/src/
├── api/
│   ├── auth.api.ts                        # [WEB-API-001] Session, inscription, connexion, réinitialisation
│   ├── me.api.ts                          # [WEB-API-002] /api/moi
│   ├── trail.api.ts                       # [WEB-API-003] Recherche, suggestion, ajustement, conseillé, page sentier
│   ├── weather.api.ts                     # [WEB-API-004] Prévisions d'une zone
│   ├── fishing.api.ts                     # [WEB-API-005] Recommandation pêche, page spot
│   ├── comparator.api.ts                  # [WEB-API-006] Comparateur
│   ├── gpx.api.ts                         # [WEB-API-007] Validation, téléchargement
│   ├── admin.api.ts                       # [WEB-API-008] /api/admin
│   └── settings.api.ts                    # [WEB-API-009] Réglages d'affichage
├── stores/
│   ├── create-store.store.ts              # [WEB-STO-001] Fabrique de magasin en mémoire
│   ├── session.store.ts                   # [WEB-STO-002] Compte connecté et rôles
│   ├── profile.store.ts                   # [WEB-STO-003] Profil, classement, consentement
│   ├── trail-search.store.ts              # [WEB-STO-004] Recherche trail en cours
│   ├── fishing-search.store.ts            # [WEB-STO-005] Recherche pêche en cours
│   └── settings.store.ts                  # [WEB-STO-006] Réglages d'affichage
└── hooks/
    ├── use-store.hook.ts                  # [WEB-HK-001] Abonnement à un magasin
    ├── use-session.hook.ts                # [WEB-HK-002] Session, connexion, déconnexion
    ├── use-auth-forms.hook.ts             # [WEB-HK-003] Inscription et réinitialisation
    ├── use-profile.hook.ts                # [WEB-HK-004] Profil, classement, consentement
    ├── use-account-data.hook.ts           # [WEB-HK-005] Export, suppression, mot de passe
    ├── use-connectivity.hook.ts           # [WEB-HK-006] État de connectivité
    ├── use-trail-search.hook.ts           # [WEB-HK-007] Recherche, ajustement
    ├── use-route-suggestion.hook.ts       # [WEB-HK-008] Suggestion par distance ou niveau
    ├── use-advised-route.hook.ts          # [WEB-HK-009] Trajet conseillé
    ├── use-trail-page.hook.ts             # [WEB-HK-010] Page sentier
    ├── use-zone-forecast.hook.ts          # [WEB-HK-011] Prévisions d'une zone
    ├── use-fishing.hook.ts                # [WEB-HK-012] Recommandation pêche
    ├── use-spot-page.hook.ts              # [WEB-HK-013] Page spot
    ├── use-comparator.hook.ts             # [WEB-HK-014] Comparateur
    ├── use-gpx-export.hook.ts             # [WEB-HK-015] Validation et téléchargement GPX
    ├── use-admin-trail-status.hook.ts     # [WEB-HK-016] Forçage d'état (admin)
    ├── use-admin-alerts.hook.ts           # [WEB-HK-017] Alertes (admin)
    ├── use-admin-parameters.hook.ts       # [WEB-HK-018] Paramètres (admin, conditionnel A-01)
    ├── use-install-prompt.hook.ts         # [WEB-HK-019] Installation sur l'écran d'accueil
    └── use-display-settings.hook.ts       # [WEB-HK-020] Fonds de carte et mentions
```

### 3.2 Tableau Normalisé des Fichiers du Module

<!-- SIGNATURE-INVENTORY-START -->
| fileId | filepath | file description |
| :--- | :--- | :--- |
| WEB-API-001 | web/src/api/auth.api.ts | Appels typés : état de session, inscription, connexion, déconnexion, demande et confirmation de réinitialisation. |
| WEB-API-002 | web/src/api/me.api.ts | Appels typés `/api/moi/…` : profil, classement, consentement, export, suppression, changement de mot de passe. |
| WEB-API-003 | web/src/api/trail.api.ts | Appels typés : recherche trail, suggestion, ajustement, trajet conseillé, page d'un sentier. Les réponses de recherche, d'ajustement et de trajet conseillé portent les résultats de calcul et les alertes en cours. |
| WEB-API-004 | web/src/api/weather.api.ts | Appel typé des prévisions sur 3 jours d'une zone. |
| WEB-API-005 | web/src/api/fishing.api.ts | Appels typés : recommandation pêche et page d'un spot. |
| WEB-API-006 | web/src/api/comparator.api.ts | Appel typé du comparateur. |
| WEB-API-007 | web/src/api/gpx.api.ts | Appels typés : validation du tracé et récupération du fichier GPX (`Blob`, non validé par schéma). |
| WEB-API-008 | web/src/api/admin.api.ts | Appels typés `/api/admin/…` : forçages, alertes, paramètres (conditionnel A-01). |
| WEB-API-009 | web/src/api/settings.api.ts | Appel typé des réglages d'affichage (fonds de carte, mentions des sources). |
| WEB-STO-001 | web/src/stores/create-store.store.ts | Fabrique de magasin en mémoire (instantané, mise à jour, abonnement) compatible avec `useSyncExternalStore`. |
| WEB-STO-002 | web/src/stores/session.store.ts | Compte connecté et rôles, en mémoire de la page. |
| WEB-STO-003 | web/src/stores/profile.store.ts | Profil facultatif, classement des sports favoris et consentement, en mémoire de la page. |
| WEB-STO-004 | web/src/stores/trail-search.store.ts | Critères, résultat, trajet choisi ou conseillé et présence d'un tracé validé pour la recherche trail en cours. |
| WEB-STO-005 | web/src/stores/fishing-search.store.ts | Créneau, point de départ et recommandation de la recherche pêche en cours. |
| WEB-STO-006 | web/src/stores/settings.store.ts | Réglages d'affichage chargés après connexion. |
| WEB-HK-001 | web/src/hooks/use-store.hook.ts | Abonnement d'un composant à un magasin. |
| WEB-HK-002 | web/src/hooks/use-session.hook.ts | Chargement de l'état de session au démarrage, connexion, déconnexion suivie de la purge locale. |
| WEB-HK-003 | web/src/hooks/use-auth-forms.hook.ts | Envoi de l'inscription et de la réinitialisation, erreurs par champ. |
| WEB-HK-004 | web/src/hooks/use-profile.hook.ts | Lecture et modification du profil, du classement et du consentement. |
| WEB-HK-005 | web/src/hooks/use-account-data.hook.ts | Export des données (fichier remis par `WEB-LIB-005`), suppression du compte suivie de la purge locale, changement du mot de passe. |
| WEB-HK-006 | web/src/hooks/use-connectivity.hook.ts | État de connectivité courant pour l'affichage des écrans hors connexion et service indisponible, lu par `useSyncExternalStore` sur l'abonnement de `WEB-SVC-002` ; action `réessayer()` (relance de l'appel ; l'évènement `online` relance le chargement). |
| WEB-HK-007 | web/src/hooks/use-trail-search.hook.ts | Lancement d'une recherche du jour même, ajustement du trajet choisi, contraintes bloquantes ; les résultats de calcul et les alertes en cours arrivent avec l'itinéraire. |
| WEB-HK-008 | web/src/hooks/use-route-suggestion.hook.ts | Suggestion d'une trace par distance ou par niveau. |
| WEB-HK-009 | web/src/hooks/use-advised-route.hook.ts | Demande du trajet conseillé et message d'indisponibilité hors panel ; les résultats de calcul et les alertes en cours arrivent avec l'itinéraire. |
| WEB-HK-010 | web/src/hooks/use-trail-page.hook.ts | Chargement de la page d'un sentier. |
| WEB-HK-011 | web/src/hooks/use-zone-forecast.hook.ts | Chargement des prévisions sur 3 jours d'une zone. |
| WEB-HK-012 | web/src/hooks/use-fishing.hook.ts | Envoi du créneau et du départ, recommandation de spots. |
| WEB-HK-013 | web/src/hooks/use-spot-page.hook.ts | Chargement de la page d'un spot. |
| WEB-HK-014 | web/src/hooks/use-comparator.hook.ts | Envoi de la demande et résultat du comparateur. |
| WEB-HK-015 | web/src/hooks/use-gpx-export.hook.ts | Validation du tracé (avec confirmation si demandée), téléchargement du fichier, annulation à toute modification. |
| WEB-HK-016 | web/src/hooks/use-admin-trail-status.hook.ts | Forçage et levée de forçage de l'état d'un sentier. |
| WEB-HK-017 | web/src/hooks/use-admin-alerts.hook.ts | Liste, création, modification et retrait des alertes. |
| WEB-HK-018 | web/src/hooks/use-admin-parameters.hook.ts | Consultation et modification des paramètres (conditionnel, revue A-01). |
| WEB-HK-019 | web/src/hooks/use-install-prompt.hook.ts | Disponibilité et déclenchement de l'invite d'installation, lus par `useSyncExternalStore` sur l'abonnement de `WEB-SVC-004`. |
| WEB-HK-020 | web/src/hooks/use-display-settings.hook.ts | Chargement des fonds de carte et des mentions des sources. |
<!-- SIGNATURE-INVENTORY-END -->

---

## 4. Spécifications Extérieures des Contrats & Rôles

- **Pas de bibliothèque de cache de requêtes imposée :** les magasins sont écrits à la main sur `useSyncExternalStore`, sans dépendance. Si l'équipe adopte une bibliothèque, son cache doit rester en mémoire, sans module de persistance (`ADR-006`).
- **Démarrage du frontend :** `use-session.hook.ts` appelle `GET /api/session`, qui renvoie `200` avec ou sans session ; un `401` à cet endroit provoquerait une purge et un rechargement en boucle.
- **Jour même :** la date de recherche n'est jamais choisie par l'utilisateur ; l'heure de départ pré-remplie est remise à l'heure courante au lancement (`SPEC-TRAIL-01` AC-1, AC-3). Le contrôle qui fait foi est côté serveur (`R-18`).
- **Annulation du tracé validé :** toute modification des critères ou du trajet vide l'indicateur « tracé validé » du magasin ; le serveur fait de même dans la session (`SPEC-GPX-01` AC-4).

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`api/` (N4)** | `shared/`, N0–N3 | `stores/`, N5 à N10, JSX, `fetch` direct | `hooks/`, `layouts/`, `pages/`, `app/` | `CASE-ARCH-03`, `CASE-ARCH-12` |
| **`stores/` (N4)** | `shared/`, N0–N3 | `api/`, N5 à N10, JSX, stockage navigateur | `hooks/` et au-delà | `CASE-ARCH-03`, `CASE-ARCH-22` |
| **`hooks/` (N5)** | `shared/`, N0–N4, autres hooks sans cycle | N6 à N10, tout JSX | `components/features/` (N7) et au-delà (jamais `components/ui/`) | `CASE-ARCH-03` |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice de Traçabilité

| ID Fichier | Specs couvertes | ADRs liés | CASEs associés |
| :--- | :--- | :--- | :--- |
| `WEB-API-001`, `WEB-HK-002..003` | `SPEC-AUTH-01..04` | `ADR-004`, `ADR-006` | `CASE-AUTH-01..26`, `CASE-AUTH-52` |
| `WEB-API-002`, `WEB-HK-004..005` | `SPEC-AUTH-05..11` | `ADR-004`, `ADR-006` | `CASE-AUTH-27..62` |
| `WEB-API-003`, `WEB-HK-007..010` | `SPEC-TRAIL-01..08` | `ADR-007` | `CASE-TRAIL-01..60` |
| `WEB-API-004`, `WEB-HK-011` | `SPEC-METEO-03`, `SPEC-METEO-06` | `ADR-005` | `CASE-METEO-11..15`, `CASE-METEO-25..31` |
| `WEB-API-005`, `WEB-HK-012..013` | `SPEC-PECHE-01..03` | `ADR-005` | `CASE-PECHE-01..03` |
| `WEB-API-006`, `WEB-HK-014` | `SPEC-COMP-01..03` | `ADR-008` | `CASE-COMP-01..03` |
| `WEB-API-007`, `WEB-HK-015` | `SPEC-GPX-01`, `SPEC-GPX-02` | `ADR-010` | `CASE-GPX-01..15` |
| `WEB-API-008`, `WEB-HK-016..018` | `SPEC-ADMIN-01..03`, `SPEC-ARCH-05` | `ADR-003`, `ADR-004` | `CASE-ADMIN-01..04` |
| `WEB-API-009`, `WEB-HK-020` | `SPEC-ARCH-06`, `SPEC-METEO-01` | `ADR-006` | `CASE-METEO-01..06` |
| `WEB-STO-001..006` | `SPEC-ARCH-06` AC-3 | `ADR-006` | `CASE-ARCH-22` |
| `WEB-HK-001` | `SPEC-ARCH-01` | `ADR-006` | `CASE-ARCH-03` |
| `WEB-HK-006` | `SPEC-ARCH-06` AC-2, `REQ-109` | `ADR-006` | `CASE-ARCH-21` |
| `WEB-HK-019` | `SPEC-ARCH-06` AC-1, `REQ-101` | `ADR-006` | `CASE-ARCH-20` |

### 6.2 Sceau Formel d'Attestation

Ce document fixe l'inventaire cible de l'état et de la logique réactive du frontend : 35 fichiers (`WEB-API-001..009`, `WEB-STO-001..006`, `WEB-HK-001..020`). Le code n'existe pas encore. L'absence de JSX, de cycle `api/` ↔ `stores/` (`CASE-ARCH-03`) et de stockage local (`CASE-ARCH-22`) sera vérifiée dès la création des fichiers.

*Document proposé pour l'état du frontend (`web/src/api/`, `stores/`, `hooks/`), en attente de validation collégiale.*
