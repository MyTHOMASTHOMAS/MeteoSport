# Signature de Domaine — `web/src/layouts/`, `pages/` & `app/` (Frontend N8–N10 : Gabarits, écrans et Composition Root)

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Domaine :** `WEB-ROOT`  
**Couche DAG :** Étage 2B — N8 `layouts/`, N9 `pages/`, N10 `app/`  
**Peut importer :** `layouts/` → `shared/`, N0–N7 ; `pages/` → `shared/`, N0–N8 ; `app/` → `shared/`, N0–N9  
**Peut être importé par :** `layouts/` → `pages/`, `app/` ; `pages/` → `app/` ; `app/` → *(personne : point terminal)*  
**Référentiel :** [`signature.md`](./signature.md), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-01` étage 2B, `SPEC-ARCH-04`, `SPEC-ARCH-06`, `SPEC-ARCH-09`), [`ADR-001`](../adr/ADR-001-architecture-stack-locale.md), [`ADR-006`](../adr/ADR-006-frontend-pwa-cartographie.md).

---

## 1. Contexte, Rôle & Principes Directeurs

`layouts/` porte les gabarits mobile-first et les gardes visuelles (session, rôle administrateur, connectivité). `pages/` contient un écran par route, autonome. `app/` est la **Composition Root du frontend** : validation de l'environnement, enregistrement du Service Worker, routeur et montage de React.

### 1.1 Principes d'Ingénierie & Règles d'Or

1. **Pages autonomes (`SPEC-ARCH-01` cas limite 3) :** une page n'importe jamais une autre page ; ce qui est partagé descend dans `components/`.
2. **Composition Root unique (`SPEC-ARCH-04`) :** seul `app/main.tsx` démarre l'application ; aucun autre module ne produit d'effet à l'import (`SPEC-ARCH-09`).
3. **Gardes visuelles, sécurité serveur :** les gardes de `layouts/` évitent d'afficher un écran inutilisable ; c'est le backend qui refuse l'accès (`401` / `403`).
4. **Connectivité au plus haut :** le gabarit de connectivité enveloppe toute l'application, pour que l'écran hors connexion remplace n'importe quel écran (`REQ-109`).

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Micro)

### 2.1 Positionnement dans le DAG Macro

```text
       ┌──────────────────────────────────────────┐
       │ shared/ · N0 … N7 (jusqu'à features/)    │
       └────────────────────▲─────────────────────┘
       ┌────────────────────┴─────────────────────┐
       │ layouts/ (N8)   gabarits et gardes       │
       └────────────────────▲─────────────────────┘
       ┌────────────────────┴─────────────────────┐
       │ pages/ (N9)     un écran par route       │  ✗ aucun import entre pages
       └────────────────────▲─────────────────────┘
       ┌────────────────────┴─────────────────────┐
       │ app/ (N10)      main.tsx · App · router   │  point terminal
       └──────────────────────────────────────────┘
```

### 2.2 Micro-DAG Intra-Couche (Ordre Topologique Strict)

$$\text{layouts} \prec \text{pages} \prec \text{app/router} \prec \text{app/App} \prec \text{app/main}$$

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Schéma d'Arbre de Scène

```text
web/src/
├── layouts/
│   ├── connectivity-layout.tsx               # [WEB-LAY-001] Hors connexion / service indisponible
│   ├── public-layout.tsx                     # [WEB-LAY-002] Écrans sans session
│   ├── main-layout.tsx                       # [WEB-LAY-003] Coque mobile connectée
│   ├── auth-guard-layout.tsx                 # [WEB-LAY-004] Garde de session
│   └── admin-guard-layout.tsx                # [WEB-LAY-005] Garde du rôle administrateur
├── pages/
│   ├── login-page.tsx                        # [WEB-PG-001] Connexion
│   ├── registration-page.tsx                 # [WEB-PG-002] Inscription
│   ├── password-reset-request-page.tsx       # [WEB-PG-003] Demande de réinitialisation
│   ├── password-reset-page.tsx               # [WEB-PG-004] Nouveau mot de passe
│   ├── legal-page.tsx                        # [WEB-PG-005] CGU et politique de confidentialité
│   ├── home-page.tsx                         # [WEB-PG-006] Accueil « Aujourd'hui »
│   ├── trail-search-page.tsx                 # [WEB-PG-007] Recherche trail
│   ├── trail-result-page.tsx                 # [WEB-PG-008] Résultat d'une recherche trail
│   ├── advised-route-page.tsx                # [WEB-PG-009] Trajet conseillé
│   ├── trail-page.tsx                        # [WEB-PG-010] Page d'un sentier
│   ├── fishing-page.tsx                      # [WEB-PG-011] Recommandation pêche
│   ├── spot-page.tsx                         # [WEB-PG-012] Page d'un spot
│   ├── comparator-page.tsx                   # [WEB-PG-013] Ancien chemin du comparateur
│   ├── profile-page.tsx                      # [WEB-PG-014] Profil et données personnelles
│   ├── admin-trail-status-page.tsx           # [WEB-PG-015] Administration : état des sentiers
│   ├── admin-alerts-page.tsx                 # [WEB-PG-016] Administration : alertes
│   ├── admin-parameters-page.tsx             # [WEB-PG-017] Administration : paramètres (conditionnel A-01)
│   └── not-found-page.tsx                    # [WEB-PG-018] Page introuvable
└── app/
    ├── router.tsx                            # [WEB-APP-001] Table des routes et gardes
    ├── App.tsx                               # [WEB-APP-002] Composant racine
    └── main.tsx                              # [WEB-APP-003] Démarrage du frontend
```

### 3.2 Tableau Normalisé des Fichiers du Module

<!-- SIGNATURE-INVENTORY-START -->
| fileId | filepath | file description |
| :--- | :--- | :--- |
| WEB-LAY-001 | web/src/layouts/connectivity-layout.tsx | Gabarit racine qui remplace l'écran courant par l'écran hors connexion ou « service indisponible » selon la connectivité. |
| WEB-LAY-002 | web/src/layouts/public-layout.tsx | Gabarit des écrans accessibles sans session (connexion, inscription, réinitialisation, mentions légales). |
| WEB-LAY-003 | web/src/layouts/main-layout.tsx | Coque mobile de l'application connectée : en-tête, navigation principale, bouton d'installation, contenu, pied de page avec les mentions des sources (Open-Meteo CC BY 4.0…) lues par `WEB-HK-020` (`ADR-005`, `SPEC-METEO-01`). |
| WEB-LAY-004 | web/src/layouts/auth-guard-layout.tsx | Garde de session : renvoie vers la connexion si aucun compte n'est connecté. |
| WEB-LAY-005 | web/src/layouts/admin-guard-layout.tsx | Garde du rôle administrateur : affiche un refus si le compte n'a pas le rôle ; porte la navigation interne de l'espace d'administration (« État des sentiers », « Alertes »). |
| WEB-PG-001 | web/src/pages/login-page.tsx | Écran de connexion. |
| WEB-PG-002 | web/src/pages/registration-page.tsx | Écran d'inscription ; une inscription réussie redirige vers `WEB-PG-014` en mode « bienvenue » (`SPEC-AUTH-01`, `ECR-CPT-04`). |
| WEB-PG-003 | web/src/pages/password-reset-request-page.tsx | Écran de demande du lien de réinitialisation. |
| WEB-PG-004 | web/src/pages/password-reset-page.tsx | Écran de saisie du nouveau mot de passe à partir du lien. |
| WEB-PG-005 | web/src/pages/legal-page.tsx | Conditions d'utilisation et politique de confidentialité, affichées par `legal-documents` (`WEB-FT-040`). |
| WEB-PG-006 | web/src/pages/home-page.tsx | Accueil connecté « Aujourd'hui » (`ECR-TRANS-01`) : comparateur trail / pêche du jour même. |
| WEB-PG-007 | web/src/pages/trail-search-page.tsx | Écran de recherche trail (départ → arrivée, ou par distance ou niveau). |
| WEB-PG-008 | web/src/pages/trail-result-page.tsx | Résultat d'une recherche : carte, itinéraire, état des sentiers, météo au passage, prévisions 3 jours des zones de l'itinéraire (`WEB-FT-023`, `WEB-HK-011`), verdict, quantités, équipement, points d'eau, alertes, export GPX ; onglets choisi / conseillé, retour aux critères et validation fixée en bas (`ECR-TRAIL-03`). |
| WEB-PG-009 | web/src/pages/advised-route-page.tsx | Trajet conseillé sur le panel pilote, avec son explication et son export GPX. |
| WEB-PG-010 | web/src/pages/trail-page.tsx | Page d'un sentier : cotation, état, points d'eau, alertes en cours. |
| WEB-PG-011 | web/src/pages/fishing-page.tsx | Saisie du créneau et recommandation des spots. |
| WEB-PG-012 | web/src/pages/spot-page.tsx | Page d'un spot : prévisions, données marines, alertes, invitation réglementaire du littoral. |
| WEB-PG-013 | web/src/pages/comparator-page.tsx | Renvoi de l'ancien chemin `/comparateur` vers l'accueil (`WEB-PG-006`). |
| WEB-PG-014 | web/src/pages/profile-page.tsx | Profil, classement des sports, consentement, mot de passe, accès aux CGU et à la politique de confidentialité (`WEB-FT-040`), entrée « Administration » visible avec le rôle (`ECR-CPT-05`), export et suppression du compte ; en mode « bienvenue » après l'inscription : profil facultatif, message « consentement refusé », bouton « Plus tard » (`ECR-CPT-04`). |
| WEB-PG-015 | web/src/pages/admin-trail-status-page.tsx | Administration de l'état des sentiers (forçages). |
| WEB-PG-016 | web/src/pages/admin-alerts-page.tsx | Administration des alertes. |
| WEB-PG-017 | web/src/pages/admin-parameters-page.tsx | Administration des paramètres (conditionnel, revue A-01). |
| WEB-PG-018 | web/src/pages/not-found-page.tsx | Écran de route inconnue. |
| WEB-APP-001 | web/src/app/router.tsx | Table des routes de l'application et application des gabarits et gardes ; après une inscription réussie, redirection vers `WEB-PG-014` en mode « bienvenue » (profil facultatif, `SPEC-AUTH-01`, `ECR-CPT-04`). |
| WEB-APP-002 | web/src/app/App.tsx | Composant racine : gabarit de connectivité et routeur. |
| WEB-APP-003 | web/src/app/main.tsx | Démarrage : configuration validée, enregistrement du Service Worker, montage de React ; seul fichier du frontend à effet au chargement. |
<!-- SIGNATURE-INVENTORY-END -->

---

## 4. Spécifications Extérieures des Contrats & Rôles

- **Séquence de démarrage (`main.tsx`) :** validation de l'environnement (`services/config.service.ts`) ; enregistrement du Service Worker (`services/installation.service.ts`) ; montage de `App.tsx` ; chargement de l'état de session par `GET /api/session`.
- **Bibliothèque de routage :** non tranchée par les ADR. `router.tsx` est prévu pour une bibliothèque de routage côté client (par exemple React Router) ; le choix est à consigner (`ADR-006` ou nouvel ADR). Nginx renvoie `index.html` pour toute route inconnue du serveur statique (`ADR-001`).
- **Service Worker :** généré par `vite-plugin-pwa` (mode `generateSW`) ; aucun `app/sw.ts` n'est écrit (voir [`signature-web-infra.md`](./signature-web-infra.md)). Le manifeste est généré au build (hors inventaire).
- **Pages d'administration :** réservées à la garde du rôle administrateur ; l'espace se limite à l'état des sentiers et aux alertes (`REQ-023`, `SPEC-ADMIN-01`), sauf si l'option C d'`ADR-003` est confirmée.

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`layouts/` (N8)** | `shared/`, N0–N7 | `pages/`, `app/` | `pages/`, `app/` | `CASE-ARCH-03` |
| **`pages/` (N9)** | `shared/`, N0–N8 | Autres pages, `app/` | `app/` | `CASE-ARCH-03` |
| **`app/` (N10)** | `shared/`, N0–N9 | *(aucune restriction descendante)* | *(personne)* | `CASE-ARCH-03`, `CASE-ARCH-31` |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice de Traçabilité

| ID Fichier | Specs couvertes | ADRs liés | CASEs associés |
| :--- | :--- | :--- | :--- |
| `WEB-LAY-001` | `SPEC-ARCH-06` AC-2, `REQ-109` | `ADR-006` | `CASE-ARCH-21` |
| `WEB-LAY-002..003` | `SPEC-ARCH-06` AC-1, `REQ-101`, `SPEC-METEO-01` (`WEB-LAY-003`) | `ADR-005`, `ADR-006` | `CASE-ARCH-20`, `CASE-METEO-01..06` |
| `WEB-LAY-004` | `SPEC-AUTH-02`, `R-16` | `ADR-004` | `CASE-AUTH-09..14` |
| `WEB-LAY-005` | `SPEC-ADMIN-01` | `ADR-004` | `CASE-ADMIN-01` |
| `WEB-PG-001..005` | `SPEC-AUTH-01..05` | `ADR-004` | `CASE-AUTH-01..32` |
| `WEB-PG-006` | `SPEC-ARCH-06`, `SPEC-COMP-01..03` | `ADR-006`, `ADR-008` | `CASE-ARCH-20`, `CASE-COMP-01..03` |
| `WEB-PG-007..010` | `SPEC-TRAIL-01..08`, `SPEC-CALC-01..07`, `SPEC-METEO-03`, `SPEC-METEO-04`, `SPEC-GPX-01..02` | `ADR-007`, `ADR-008`, `ADR-010` | `CASE-TRAIL-01..60`, `CASE-GPX-01..15` |
| `WEB-PG-011..012` | `SPEC-PECHE-01..03`, `SPEC-ADMIN-04` | `ADR-005` | `CASE-PECHE-01..03`, `CASE-ADMIN-04` |
| `WEB-PG-013` | `SPEC-ARCH-06` | `ADR-006` | `CASE-ARCH-20` |
| `WEB-PG-014` | `SPEC-AUTH-01` AC-11, `SPEC-AUTH-05..11` | `ADR-004`, `ADR-006` | `CASE-AUTH-27..62` |
| `WEB-PG-015..017` | `SPEC-ADMIN-01..03`, `SPEC-ARCH-05` | `ADR-003`, `ADR-004` | `CASE-ADMIN-01..04` |
| `WEB-PG-018` | — | `ADR-001` | `CASE-ARCH-20` |
| `WEB-APP-001..003` | `SPEC-ARCH-04`, `SPEC-ARCH-06`, `SPEC-ARCH-09`, `SPEC-AUTH-01` (`WEB-APP-001`) | `ADR-001`, `ADR-006` | `CASE-ARCH-13`, `CASE-ARCH-20`, `CASE-ARCH-31` |

### 6.2 Sceau Formel d'Attestation

Ce document fixe l'inventaire cible des gabarits, écrans et de la Composition Root du frontend : 26 fichiers (`WEB-LAY-001..005`, `WEB-PG-001..018`, `WEB-APP-001..003`). Le code n'existe pas encore. L'autonomie des pages et l'unicité du point de démarrage (`CASE-ARCH-03`, `CASE-ARCH-31`) seront vérifiées dès la création des fichiers.

*Document proposé pour la racine du frontend (`web/src/layouts/`, `pages/`, `app/`), en attente de validation collégiale.*
