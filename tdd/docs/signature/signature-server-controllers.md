# Signature de Domaine — `server/src/controllers/` & `server/src/middlewares/` (Backend N4 : Exposition HTTP)

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Domaine :** `SERVER-HTTP`  
**Couche DAG :** Étage 2C — N4 `controllers/` ∥ `middlewares/`  
**Peut importer :** `shared/`, `server/src/types/`, `server/src/utils/`, `server/src/services/`, `express`, `express-session`  
**Peut être importé par :** `server/src/routes/`, `server/src/app.ts`  
**Référentiel :** [`signature.md`](./signature.md), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-04`), [`comptes-profil.md`](../../specs/comptes-profil.md) (`SPEC-AUTH-02`, `SPEC-AUTH-08`, `SPEC-AUTH-10`), [`administration.md`](../../specs/administration.md) (`SPEC-ADMIN-01`), [`ADR-001`](../adr/ADR-001-architecture-stack-locale.md), [`ADR-004`](../adr/ADR-004-securite-auth-rgpd.md), [`ADR-006`](../adr/ADR-006-frontend-pwa-cartographie.md), [`ADR-010`](../adr/ADR-010-generation-validation-gpx.md), [`ADR-011`](../adr/ADR-011-strategie-tests-tdd.md).

---

## 1. Contexte, Rôle & Principes Directeurs

Les **contrôleurs** traduisent une requête HTTP en appel de service et le résultat en réponse JSON. Les **middlewares** portent ce qui s'applique à plusieurs routes : session, relecture du compte, contrôle d'accès par rôle, protection CSRF, validation des entrées, en-têtes de cache, 404 et gestion des erreurs.

### 1.1 Principes d'Ingénierie & Règles d'Or

1. **Uniquement par les services (`SPEC-ARCH-01` AC-4) :** aucun import de `domain/`, `libs/` ni `config/`.
2. **Fabriques injectées (`SPEC-ARCH-04` AC-1) :** chaque contrôleur et chaque middleware est une fonction qui reçoit ses services et réglages et renvoie des gestionnaires Express. Aucun singleton.
3. **Entrées validées (`SPEC-ARCH-08`) :** tout corps, paramètre ou requête est validé par un schéma de `shared/` avant d'atteindre un service.
4. **Erreurs neutres (`SPEC-ARCH-04` AC-3) :** toute erreur renvoie `{ message }`, sans pile, sans requête SQL, sans donnée sensible. Les promesses rejetées remontent seules au middleware d'erreur (Express 5).
5. **Codes de refus fixés, messages neutres :** `400` entrée invalide, ou lien de réinitialisation invalide, expiré ou déjà utilisé ; `403` connexion refusée (identifiants ou blocage : même code, même message), mot de passe actuel refusé en session (erreur ou blocage : même code, même message) et rôle manquant ; `409` identifiant déjà utilisé à l'inscription (message « identifiant indisponible », rien sur le compte existant ; compromis de `SPEC-AUTH-01` cas limite 2) ; `401` **uniquement** quand la session est absente sur une route `utilisateur` ou `administrateur`, puisque le frontend purge tout sur `401` (`ADR-006`, revue de cohérence A-11). Aucun message ne révèle l'existence d'un compte, un blocage ou la cause précise d'un refus. Le corps reste `{ message }` seul (`SHD-SCH-001`).
6. **Aucun identifiant de compte dans les routes `/api/moi/…` (`ADR-004`) :** le compte visé est toujours celui de la session.

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Micro)

### 2.1 Positionnement dans le DAG Macro

```text
                     ┌───────────────────┐
                     │  services/ (N3)   │
                     └─────────┬─────────┘
                ┌──────────────┴──────────────┐
         ┌──────▼───────┐              ┌──────▼───────┐
         │ controllers/ │      ∥       │ middlewares/ │   N4 (aucun import mutuel)
         └──────┬───────┘              └──────┬───────┘
                └──────────────┬──────────────┘
                     ┌─────────▼─────────┐
                     │   routes/ (N5)    │   registre unique des routes
                     └─────────┬─────────┘
                     ┌─────────▼─────────┐
                     │ app.ts · index.ts │   N6
                     └───────────────────┘
```

### 2.2 Micro-DAG Intra-Couche (Ordre Topologique Strict)

$$\text{controllers} \parallel \text{middlewares}$$

Aucun contrôleur n'importe un autre contrôleur ; aucun middleware n'importe un contrôleur. L'ordre d'application des middlewares est fixé par `app.ts` (voir [`signature-server-src.md`](./signature-server-src.md)).

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Schéma d'Arbre de Scène

```text
server/src/
├── controllers/
│   ├── auth.controller.ts                 # [SRV-CTL-001] État de session, inscription, connexion, déconnexion, réinitialisation
│   ├── me-profile.controller.ts           # [SRV-CTL-002] /api/moi : profil, classement, consentement
│   ├── me-account.controller.ts           # [SRV-CTL-003] /api/moi : export, suppression, mot de passe
│   ├── trail-search.controller.ts         # [SRV-CTL-004] Recherche, suggestion, ajustement, trajet conseillé
│   ├── trail-page.controller.ts           # [SRV-CTL-005] Page d'un sentier
│   ├── weather.controller.ts              # [SRV-CTL-006] Prévisions d'une zone
│   ├── fishing.controller.ts              # [SRV-CTL-007] Recommandation pêche et page d'un spot
│   ├── comparator.controller.ts           # [SRV-CTL-008] Comparateur
│   ├── gpx.controller.ts                  # [SRV-CTL-009] Validation du tracé et téléchargement
│   ├── admin-trail.controller.ts          # [SRV-CTL-010] Forçage de l'état des sentiers
│   ├── admin-alert.controller.ts          # [SRV-CTL-011] Alertes génériques
│   ├── admin-parameter.controller.ts      # [SRV-CTL-012] Paramètres (conditionnel A-01)
│   └── public-settings.controller.ts      # [SRV-CTL-013] Réglages d'affichage (fonds de carte, mentions)
└── middlewares/
    ├── session.middleware.ts              # [SRV-MDW-001] Session express-session et cookie
    ├── current-account.middleware.ts      # [SRV-MDW-002] Relecture du compte et des rôles (session invalide : anonyme)
    ├── access-control.middleware.ts       # [SRV-MDW-003] Contrôle d'accès par niveau de route (`401` / `403`)
    ├── origin-check.middleware.ts         # [SRV-MDW-004] Protection CSRF par l'en-tête Origin
    ├── json-body.middleware.ts            # [SRV-MDW-005] Corps JSON uniquement, taille bornée
    ├── request-validation.middleware.ts   # [SRV-MDW-006] Validation Zod des entrées
    ├── no-store.middleware.ts             # [SRV-MDW-007] Cache-Control: no-store
    ├── not-found.middleware.ts            # [SRV-MDW-008] 404 JSON pour /api/*
    └── error-handler.middleware.ts        # [SRV-MDW-009] Erreurs normalisées { message }
```

### 3.2 Tableau Normalisé des Fichiers du Module

<!-- SIGNATURE-INVENTORY-START -->
| fileId | filepath | file description |
| :--- | :--- | :--- |
| SRV-CTL-001 | server/src/controllers/auth.controller.ts | État de la session courante, inscription (le service renvoie le compte, le contrôleur régénère la session), connexion (régénération de session), déconnexion (destruction et `Clear-Site-Data`), demande et confirmation de réinitialisation. |
| SRV-CTL-002 | server/src/controllers/me-profile.controller.ts | Routes `/api/moi/…` du profil facultatif, du classement des sports favoris et du consentement, pour le compte de la session. |
| SRV-CTL-003 | server/src/controllers/me-account.controller.ts | Routes `/api/moi/…` de l'export JSON, de la suppression du compte (avec `Clear-Site-Data`) et du changement de mot de passe. |
| SRV-CTL-004 | server/src/controllers/trail-search.controller.ts | Recherche départ → arrivée, suggestion par distance ou niveau, ajustement du trajet choisi, trajet conseillé ; réponse de la recherche, de l'ajustement et du trajet conseillé = itinéraire et résultats de calcul (`SHD-SCH-006` incluant `SHD-SCH-007`) ; retire de la session le tracé validé à chacune de ces requêtes. |
| SRV-CTL-005 | server/src/controllers/trail-page.controller.ts | Page d'un sentier (cotation, état daté, points d'eau, alertes en cours). |
| SRV-CTL-006 | server/src/controllers/weather.controller.ts | Prévisions sur 3 jours d'une zone, avec fraîcheur et messages d'indisponibilité. |
| SRV-CTL-007 | server/src/controllers/fishing.controller.ts | Recommandation des spots pour le créneau du jour même et page d'un spot. |
| SRV-CTL-008 | server/src/controllers/comparator.controller.ts | Comparateur trail / pêche du jour même. |
| SRV-CTL-009 | server/src/controllers/gpx.controller.ts | Validation du tracé (rangé dans la session, un seul à la fois) et téléchargement du fichier GPX du tracé de la session, sans identifiant dans l'URL ; retire le tracé de la session quand la relecture au téléchargement annule la validation. |
| SRV-CTL-010 | server/src/controllers/admin-trail.controller.ts | Routes `/api/admin/…` de forçage et de levée de forçage de l'état d'un sentier. |
| SRV-CTL-011 | server/src/controllers/admin-alert.controller.ts | Routes `/api/admin/…` de création, modification et retrait des alertes. |
| SRV-CTL-012 | server/src/controllers/admin-parameter.controller.ts | Routes `/api/admin/…` de consultation et de modification des paramètres (conditionnel, revue A-01). |
| SRV-CTL-013 | server/src/controllers/public-settings.controller.ts | Réglages d'affichage non sensibles : fonds de carte et mentions des sources. |
| SRV-MDW-001 | server/src/middlewares/session.middleware.ts | Configuration d'`express-session` : cookie `HttpOnly`, `SameSite=Lax`, `rolling`, durée d'inactivité paramétrée, magasin injecté. |
| SRV-MDW-002 | server/src/middlewares/current-account.middleware.ts | Relecture du compte et des rôles à chaque requête ; session invalide détruite, puis la requête continue en anonyme (aucun `401` émis ici). |
| SRV-MDW-003 | server/src/middlewares/access-control.middleware.ts | Application du niveau d'accès déclaré au registre : `401` avec `Clear-Site-Data` quand la session est absente sur une route `utilisateur` ou `administrateur`, `403` sans le rôle requis. |
| SRV-MDW-004 | server/src/middlewares/origin-check.middleware.ts | Refus des requêtes modifiant des données dont l'en-tête `Origin` n'est pas celui de l'application. |
| SRV-MDW-005 | server/src/middlewares/json-body.middleware.ts | Acceptation des seuls corps JSON, avec taille maximale. |
| SRV-MDW-006 | server/src/middlewares/request-validation.middleware.ts | Validation du corps, des paramètres et de la requête par un schéma de `shared/` ; refus `400` motivé. |
| SRV-MDW-007 | server/src/middlewares/no-store.middleware.ts | En-tête `Cache-Control: no-store` sur les réponses contenant des données personnelles. |
| SRV-MDW-008 | server/src/middlewares/not-found.middleware.ts | Réponse `404` `{ message }` pour toute route `/api/*` inconnue. |
| SRV-MDW-009 | server/src/middlewares/error-handler.middleware.ts | Gestionnaire global d'erreurs : journalisation masquée côté serveur, réponse `{ message }` neutre, `500` générique pour l'imprévu. |
<!-- SIGNATURE-INVENTORY-END -->

---

## 4. Spécifications Extérieures des Contrats & Rôles

### 4.1 Matrice des Routes (proposition)

Toute consultation exige un compte connecté (`R-16`) : hors authentification, les routes sont au moins de niveau `utilisateur`. Les chemins exacts sont centralisés dans `shared/src/constants/api-paths.constants.ts`.

| Verbe | Chemin | Contrôleur | Niveau d'accès | Rôle | Refus |
| :--- | :--- | :---: | :---: | :--- | :--- |
| `GET` | `/api/session` | `SRV-CTL-001` | `public` | État de connexion et rôles ; renvoie `200` même sans session (jamais `401`, sinon purge en boucle au démarrage du frontend) | — |
| `POST` | `/api/auth/inscription` | `SRV-CTL-001` | `public` | Inscription (`SPEC-AUTH-01`) | `400`, `409` |
| `POST` | `/api/auth/connexion` | `SRV-CTL-001` | `public` | Connexion, message neutre (`SPEC-AUTH-02`, `SPEC-AUTH-04`) | `400`, `403` |
| `POST` | `/api/auth/deconnexion` | `SRV-CTL-001` | `utilisateur` | Déconnexion, `Clear-Site-Data` (`SPEC-AUTH-02`) | `401` |
| `POST` | `/api/auth/reinitialisation` | `SRV-CTL-001` | `public` | Demande de lien, réponse identique (`SPEC-AUTH-03`) | `200` toujours, réponse identique |
| `POST` | `/api/auth/reinitialisation/confirmation` | `SRV-CTL-001` | `public` | Nouveau mot de passe par jeton (`SPEC-AUTH-03`) | `400` |
| `GET`, `PUT` | `/api/moi/profil` | `SRV-CTL-002` | `utilisateur` | Profil facultatif (`SPEC-AUTH-06`) | `401`, `400` |
| `PUT` | `/api/moi/classement` | `SRV-CTL-002` | `utilisateur` | Classement des sports (`SPEC-AUTH-07`) | `401`, `400` |
| `GET`, `PUT`, `DELETE` | `/api/moi/consentement` | `SRV-CTL-002` | `utilisateur` | Consentement et retrait (`SPEC-AUTH-05`) | `401`, `400` |
| `GET` | `/api/moi/export` | `SRV-CTL-003` | `utilisateur` | Export JSON (`SPEC-AUTH-09`) | `401`, `400` |
| `POST` | `/api/moi/suppression` | `SRV-CTL-003` | `utilisateur` | Suppression avec mot de passe (`SPEC-AUTH-10`) | `401`, `400`, `403` |
| `PUT` | `/api/moi/mot-de-passe` | `SRV-CTL-003` | `utilisateur` | Changement du mot de passe (`SPEC-AUTH-11`) | `401`, `400`, `403` |
| `POST` | `/api/trail/recherche` | `SRV-CTL-004` | `utilisateur` | Recherche départ → arrivée (`SPEC-TRAIL-01..03`) ; réponse : itinéraire et résultats de calcul (`SHD-SCH-006` incluant `SHD-SCH-007`) | `401`, `400`, `404` |
| `POST` | `/api/trail/suggestion` | `SRV-CTL-004` | `utilisateur` | Suggestion par distance ou niveau (`SPEC-TRAIL-04`) | `401`, `400`, `404` |
| `POST` | `/api/trail/ajustement` | `SRV-CTL-004` | `utilisateur` | Remplacement d'un sentier (`SPEC-TRAIL-02`) ; réponse : itinéraire et résultats de calcul (`SHD-SCH-006` incluant `SHD-SCH-007`) | `401`, `400`, `404` |
| `POST` | `/api/trail/trajet-conseille` | `SRV-CTL-004` | `utilisateur` | Trajet conseillé (`SPEC-TRAIL-07`) ; réponse : itinéraire et résultats de calcul (`SHD-SCH-006` incluant `SHD-SCH-007`) | `401`, `400`, `404` |
| `GET` | `/api/sentiers/:id` | `SRV-CTL-005` | `utilisateur` | Page d'un sentier (`SPEC-TRAIL-08`) | `401`, `400`, `404` |
| `GET` | `/api/meteo/zones/:id/previsions` | `SRV-CTL-006` | `utilisateur` | Prévisions 3 jours d'une zone (`SPEC-METEO-03`) | `401`, `400`, `404` |
| `POST` | `/api/peche/recommandation` | `SRV-CTL-007` | `utilisateur` | Recommandation de spots (`SPEC-PECHE-01`, `SPEC-PECHE-02`) | `401`, `400`, `404` |
| `GET` | `/api/spots/:id` | `SRV-CTL-007` | `utilisateur` | Page d'un spot (`SPEC-PECHE-03`) | `401`, `400`, `404` |
| `POST` | `/api/comparateur` | `SRV-CTL-008` | `utilisateur` | Comparateur (`SPEC-COMP-01..03`) | `401`, `400`, `404` |
| `POST` | `/api/gpx/validation` | `SRV-CTL-009` | `utilisateur` | Validation du tracé (`SPEC-GPX-01`) | `200` avec l'issue (validé, confirmation requise, refusé) ; `401`, `400` |
| `GET` | `/api/gpx/telechargement` | `SRV-CTL-009` | `utilisateur` | Fichier `.gpx` du tracé de la session (`SPEC-GPX-02`) | `401`, `400`, `404` |
| `PUT`, `DELETE` | `/api/admin/sentiers/:id/forcage` | `SRV-CTL-010` | `administrateur` | Forçage de l'état (`SPEC-ADMIN-02`) | `401`, `403` |
| `GET`, `POST` | `/api/admin/alertes` | `SRV-CTL-011` | `administrateur` | Liste et création d'alertes (`SPEC-ADMIN-03`) | `401`, `403` |
| `PUT`, `DELETE` | `/api/admin/alertes/:id` | `SRV-CTL-011` | `administrateur` | Modification et retrait d'une alerte (`SPEC-ADMIN-03`) | `401`, `403` |
| `GET`, `PUT` | `/api/admin/parametres` | `SRV-CTL-012` | `administrateur` | Paramètres (conditionnel, revue A-01) | `401`, `403` |
| `GET` | `/api/reglages-affichage` | `SRV-CTL-013` | `utilisateur` | Fonds de carte et mentions des sources (`ADR-006`) | `401`, `400`, `404` |

Le corps d'un refus est `{ message }` seul (`SHD-SCH-001`). Aucun message ne révèle l'existence d'un compte, un blocage ou la cause précise d'un refus : connexion refusée par identifiants ou par blocage, mot de passe actuel refusé par erreur ou par blocage, donnent le même code et le même message. `401` n'est émis que par `SRV-MDW-003` (session absente) ; `400` par `SRV-MDW-006` ; `404` par `SRV-MDW-008` ou pour une ressource absente.

### 4.2 Principes Contractuels Détaillés

- **Session invalide :** `current-account` détruit la session invalide puis laisse la requête continuer en anonyme, y compris sur `GET /api/session` et les routes `public`. Seul `access-control` émet `401` (avec `Clear-Site-Data`), quand la session est absente sur une route `utilisateur` ou `administrateur`, et `403` sans le rôle requis.
- **Ordre des middlewares :** fixé par `app.ts` : `json-body` → `session` → `current-account` → `origin-check` → route (contrôle d'accès, validation, `no-store`, contrôleur) → `not-found` → `error-handler`.
- **Rôles relus à chaque requête :** le retrait du rôle administrateur prend effet dès la requête suivante, sans déconnexion (`ADR-004`).
- **Tracé GPX en session :** le contrôleur GPX range dans `req.session` la description du tracé validé renvoyée par le service (forme déclarée dans `SRV-TYP-015`). `SRV-CTL-004` la retire à toute recherche, suggestion, ajustement ou trajet conseillé, et `SRV-CTL-009` quand la relecture au téléchargement annule la validation (décision de `SRV-DOM-026`) (`ADR-010` point 2).
- **Accès croisé impossible par construction :** les contrôleurs `me-*` et `gpx` ne lisent jamais d'identifiant de compte ni de tracé dans la requête (`ADR-011` point 19).

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`controllers/`** | `shared/`, `types/`, `utils/`, `services/`, `express` | `domain/`, `libs/`, `config/`, `middlewares/`, `routes/`, `app.ts`, `index.ts`, autres contrôleurs | `routes/`, `app.ts` | `CASE-ARCH-04` |
| **`middlewares/`** | `shared/`, `types/`, `utils/`, `services/`, `express`, `express-session` | `domain/`, `libs/`, `config/`, `controllers/`, `routes/`, `app.ts`, `index.ts` | `routes/`, `app.ts` | `CASE-ARCH-04`, `CASE-ARCH-15` |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice de Traçabilité

| ID Fichier | Specs couvertes | ADRs liés | CASEs associés |
| :--- | :--- | :--- | :--- |
| `SRV-CTL-001` | `SPEC-AUTH-01..04` | `ADR-004`, `ADR-006` | `CASE-AUTH-01..26`, `CASE-AUTH-52` |
| `SRV-CTL-002` | `SPEC-AUTH-05..08` | `ADR-004` | `CASE-AUTH-27..40` |
| `SRV-CTL-003` | `SPEC-AUTH-09..11` | `ADR-004`, `ADR-006` | `CASE-AUTH-41..48`, `CASE-AUTH-54..62` |
| `SRV-CTL-004` | `SPEC-TRAIL-01..07` | `ADR-007`, `ADR-008`, `ADR-010` | `CASE-TRAIL-01..45` |
| `SRV-CTL-005` | `SPEC-TRAIL-08` | `ADR-002` | `CASE-TRAIL-46..49` |
| `SRV-CTL-006` | `SPEC-METEO-03`, `SPEC-METEO-06` | `ADR-005` | `CASE-METEO-11..15` |
| `SRV-CTL-007` | `SPEC-PECHE-01..03` | `ADR-005` | `CASE-PECHE-01..03` |
| `SRV-CTL-008` | `SPEC-COMP-01..03` | `ADR-008` | `CASE-COMP-01..03` |
| `SRV-CTL-009` | `SPEC-GPX-01`, `SPEC-GPX-02` | `ADR-010` | `CASE-GPX-01..15`, `CASE-GPX-21` |
| `SRV-CTL-010` | `SPEC-ADMIN-02` | `ADR-004` | `CASE-ADMIN-02` |
| `SRV-CTL-011` | `SPEC-ADMIN-03` | `ADR-004` | `CASE-ADMIN-03`, `CASE-ADMIN-04` |
| `SRV-CTL-012` | `SPEC-ARCH-05` | `ADR-003` | `CASE-ARCH-16` |
| `SRV-CTL-013` | `SPEC-ARCH-06`, `SPEC-METEO-01` | `ADR-006` | `CASE-METEO-01..06` |
| `SRV-MDW-001` | `SPEC-AUTH-02` | `ADR-004` | `CASE-AUTH-09..14` |
| `SRV-MDW-002` | `SPEC-AUTH-10` AC-4 et AC-5 | `ADR-004`, `ADR-006` | `CASE-AUTH-45..48` |
| `SRV-MDW-003` | `SPEC-AUTH-08`, `SPEC-AUTH-10` AC-4 et AC-5, `SPEC-ADMIN-01`, `REQ-106` | `ADR-004`, `ADR-006`, `ADR-011` | `CASE-AUTH-39`, `CASE-AUTH-40`, `CASE-AUTH-48`, `CASE-AUTH-54`, `CASE-ADMIN-01` |
| `SRV-MDW-004..005` | `SPEC-AUTH-02` | `ADR-004` | `CASE-AUTH-09..14` |
| `SRV-MDW-006` | `SPEC-ARCH-08` | `ADR-001`, `ADR-012` | `CASE-ARCH-28` |
| `SRV-MDW-007` | `SPEC-AUTH-02` AC-7 | `ADR-004`, `ADR-006` | `CASE-AUTH-52` |
| `SRV-MDW-008..009` | `SPEC-ARCH-04` | `ADR-001` | `CASE-ARCH-15` |

### 6.2 Sceau Formel d'Attestation

Ce document fixe l'inventaire cible de l'exposition HTTP du backend : 22 fichiers (`SRV-CTL-001..013`, `SRV-MDW-001..009`). Le code n'existe pas encore. L'étanchéité vis-à-vis de `domain/`, `libs/` et `config/` (`CASE-ARCH-04`), la neutralité des erreurs (`CASE-ARCH-15`) et le contrôle d'accès route par route (`ADR-011` point 18) seront vérifiés dès la création des fichiers.

*Document proposé pour l'exposition HTTP du backend (`server/src/controllers/`, `server/src/middlewares/`), en attente de validation collégiale.*
