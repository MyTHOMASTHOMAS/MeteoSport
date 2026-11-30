# Signature de Domaine — `web/src/components/` (Frontend N6–N7 : Composants unitaires et composants métier)

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Domaine :** `WEB-COMPONENTS`  
**Couche DAG :** Étage 2B — N6 `components/ui/`, N7 `components/features/`  
**Peut importer :** `components/ui/` → `shared/` (constantes, types), N0–N1, autres composants `ui/` ; `components/features/` → `shared/`, N0–N6, autres composants `features/` sans cycle  
**Peut être importé par :** `components/features/` (pour `ui/`), `layouts/`, `pages/`, `app/`  
**Référentiel :** [`signature.md`](./signature.md), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-01` étage 2B, `SPEC-ARCH-06`), [`ADR-006`](../adr/ADR-006-frontend-pwa-cartographie.md), specs de domaine (`AUTH`, `TRAIL`, `CALC`, `METEO`, `PECHE`, `COMP`, `GPX`, `ADMIN`).

---

## 1. Contexte, Rôle & Principes Directeurs

`components/ui/` rassemble les composants atomiques réutilisables, sans logique métier ni appel à l'API. `components/features/` rassemble les composants construits pour un domaine (formulaire de recherche trail, carte, carte de verdict, frise météo, carte de spot, formulaires d'administration), rangés par domaine dans des sous-dossiers.

### 1.1 Principes d'Ingénierie & Règles d'Or

1. **`ui/` sans dépendance applicative (`SPEC-ARCH-01` cas limite 2) :** aucun import de `hooks/`, `api/`, `stores/`, `services/`, `libs/` ni `config/`. Seuls les hooks natifs de React (`useState`, `useEffect`, `useRef`, `useId`) sont permis.
2. **`features/` pilotés par les hooks :** un composant métier obtient ses données par un hook de `hooks/` ou par ses props, jamais par un appel direct à l'API.
3. **Mobile d'abord (`SPEC-ARCH-06` AC-1) :** styles écrits pour le petit écran puis élargis par `min-width` ; zones tactiles d'au moins 44 px ; aucun défilement horizontal parasite ; CSS Modules (`*.module.css`, hors inventaire).
4. **Accessibilité minimale :** chaque champ a un libellé associé (`useId`), la carte ne capture pas le défilement de la page sur mobile (`ADR-006`).
5. **Arité (`SPEC-ARCH-07` AC-3) :** un composant ne reçoit qu'un objet `props` typé.

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Micro)

### 2.1 Positionnement dans le DAG Macro

```text
           ┌────────────────────────────────────────┐
           │ shared/ · N0 · N1                      │
           └──────────────────▲─────────────────────┘
           ┌──────────────────┴─────────────────────┐
           │ components/ui/ (N6)                    │  ✗ hooks, api, stores, services, libs
           └──────────────────▲─────────────────────┘
           ┌──────────────────┴─────────────────────┐
           │ components/features/ (N7)              │  ← hooks (N5), api ∥ stores (N4), libs (N2)
           └──────────────────▲─────────────────────┘
           ┌──────────────────┴─────────────────────┐
           │ layouts (N8) → pages (N9) → app (N10)  │
           └────────────────────────────────────────┘
```

### 2.2 Micro-DAG Intra-Couche (Ordre Topologique Strict)

$$\text{ui} \prec \text{features}$$

Au sein de `features/` : $(\text{alerts} \parallel \text{meteo} \parallel \text{calc} \parallel \text{app-shell}) \prec (\text{trail} \parallel \text{peche}) \prec (\text{comp} \parallel \text{gpx})$ ; `auth/`, `profile/` et `admin/` n'importent que `ui/` et `alerts/`.

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Schéma d'Arbre de Scène

```text
web/src/components/
├── ui/
│   ├── button.tsx                              # [WEB-UI-001] Bouton
│   ├── text-field.tsx                          # [WEB-UI-002] Champ texte avec libellé et erreur
│   ├── select-field.tsx                        # [WEB-UI-003] Liste déroulante
│   ├── checkbox-field.tsx                      # [WEB-UI-004] Case à cocher
│   ├── badge.tsx                               # [WEB-UI-005] Pastille d'état
│   ├── card.tsx                                # [WEB-UI-006] Carte de contenu
│   ├── modal.tsx                               # [WEB-UI-007] Fenêtre de confirmation
│   ├── alert-banner.tsx                        # [WEB-UI-008] Bandeau d'information ou d'avertissement
│   ├── loader.tsx                              # [WEB-UI-009] Indicateur de chargement
│   ├── empty-state.tsx                         # [WEB-UI-010] État vide
│   ├── sortable-list.tsx                       # [WEB-UI-011] Liste réordonnable au toucher
│   ├── radio-group.tsx                         # [WEB-UI-012] Groupe de boutons radio
│   ├── tabs.tsx                                # [WEB-UI-013] Onglets / contrôle segmenté
│   └── stepper.tsx                             # [WEB-UI-014] Indicateur d'étapes
└── features/
    ├── auth/
    │   ├── login-form.tsx                      # [WEB-FT-001] Connexion
    │   ├── registration-form.tsx               # [WEB-FT-002] Inscription
    │   ├── password-reset-request-form.tsx     # [WEB-FT-003] Demande de réinitialisation
    │   ├── password-reset-form.tsx             # [WEB-FT-004] Nouveau mot de passe par lien
    │   ├── password-change-form.tsx            # [WEB-FT-005] Changement du mot de passe
    │   ├── consent-form.tsx                    # [WEB-FT-006] Consentement
    │   └── legal-documents.tsx                 # [WEB-FT-040] CGU et politique de confidentialité
    ├── profile/
    │   ├── profile-form.tsx                    # [WEB-FT-007] Profil facultatif
    │   ├── favorite-sports-ranking.tsx         # [WEB-FT-008] Classement des sports favoris
    │   └── account-data-actions.tsx            # [WEB-FT-009] Export et suppression du compte
    ├── trail/
    │   ├── trail-search-form.tsx               # [WEB-FT-010] Critères de recherche
    │   ├── route-suggestion-form.tsx           # [WEB-FT-011] Recherche par distance ou niveau
    │   ├── trail-map.tsx                       # [WEB-FT-012] Carte react-leaflet
    │   ├── itinerary-summary.tsx               # [WEB-FT-013] Résumé de l'itinéraire
    │   ├── trail-status-list.tsx               # [WEB-FT-014] État de chaque sentier emprunté
    │   ├── blocking-constraints-panel.tsx      # [WEB-FT-015] Contraintes bloquantes, parcours proche
    │   └── advised-route-card.tsx              # [WEB-FT-016] Trajet conseillé
    ├── calc/
    │   ├── verdict-card.tsx                    # [WEB-FT-017] Verdict et critères en cause
    │   ├── supplies-panel.tsx                  # [WEB-FT-018] Eau et nourriture
    │   ├── equipment-list.tsx                  # [WEB-FT-019] Équipement
    │   ├── water-points-list.tsx               # [WEB-FT-020] Points d'eau indicatifs
    │   └── explanation-text.tsx                # [WEB-FT-021] Explication en langage courant
    ├── meteo/
    │   ├── weather-timeline.tsx                # [WEB-FT-022] Météo à l'heure de passage
    │   ├── forecast-days.tsx                   # [WEB-FT-023] Prévisions sur 3 jours
    │   └── freshness-notice.tsx                # [WEB-FT-024] Date de mise à jour, indisponibilité
    ├── peche/
    │   ├── fishing-search-form.tsx             # [WEB-FT-025] Créneau et départ
    │   ├── fishing-spot-card.tsx               # [WEB-FT-026] Spot recommandé et critères
    │   └── spot-forecast.tsx                   # [WEB-FT-027] Prévisions d'un spot
    ├── comp/
    │   └── comparator-result.tsx               # [WEB-FT-028] Résultat du comparateur
    ├── gpx/
    │   └── gpx-export-panel.tsx                # [WEB-FT-029] Validation et téléchargement
    ├── alerts/
    │   ├── active-alerts.tsx                   # [WEB-FT-030] Alertes en cours
    │   └── coastal-regulation-notice.tsx       # [WEB-FT-031] Invitation réglementaire du littoral
    ├── admin/
    │   ├── trail-status-form.tsx               # [WEB-FT-032] Forçage de l'état d'un sentier
    │   ├── admin-alert-form.tsx                # [WEB-FT-033] Création et modification d'alerte
    │   ├── admin-alert-list.tsx                # [WEB-FT-034] Liste des alertes
    │   └── parameter-form.tsx                  # [WEB-FT-035] Paramètres (conditionnel A-01)
    └── app-shell/
        ├── offline-screen.tsx                  # [WEB-FT-036] Écran hors connexion
        ├── service-unavailable-screen.tsx      # [WEB-FT-037] Écran service indisponible
        ├── install-button.tsx                  # [WEB-FT-038] Bouton et aide d'installation
        └── main-navigation.tsx                 # [WEB-FT-039] Navigation principale mobile
```

### 3.2 Tableau Normalisé des Fichiers du Module

<!-- SIGNATURE-INVENTORY-START -->
| fileId | filepath | file description |
| :--- | :--- | :--- |
| WEB-UI-001 | web/src/components/ui/button.tsx | Bouton (variantes principal, secondaire, danger), zone tactile d'au moins 44 px. |
| WEB-UI-002 | web/src/components/ui/text-field.tsx | Champ texte avec libellé associé et message d'erreur. |
| WEB-UI-003 | web/src/components/ui/select-field.tsx | Liste déroulante avec libellé associé. |
| WEB-UI-004 | web/src/components/ui/checkbox-field.tsx | Case à cocher avec libellé associé. |
| WEB-UI-005 | web/src/components/ui/badge.tsx | Pastille d'état (ton neutre, succès, avertissement, danger). |
| WEB-UI-006 | web/src/components/ui/card.tsx | Carte de contenu. |
| WEB-UI-007 | web/src/components/ui/modal.tsx | Fenêtre de confirmation accessible. |
| WEB-UI-008 | web/src/components/ui/alert-banner.tsx | Bandeau d'information ou d'avertissement. |
| WEB-UI-009 | web/src/components/ui/loader.tsx | Indicateur de chargement. |
| WEB-UI-010 | web/src/components/ui/empty-state.tsx | Affichage d'un état vide avec message. |
| WEB-UI-011 | web/src/components/ui/sortable-list.tsx | Liste réordonnable par boutons monter / descendre, utilisable au toucher. |
| WEB-UI-012 | web/src/components/ui/radio-group.tsx | Groupe de boutons radio avec libellé, sans valeur par défaut imposée (consentement jamais pré-coché, `SPEC-AUTH-05` AC-1). |
| WEB-UI-013 | web/src/components/ui/tabs.tsx | Onglets / contrôle segmenté accessible. |
| WEB-UI-014 | web/src/components/ui/stepper.tsx | Indicateur d'étapes d'un formulaire en plusieurs écrans. |
| WEB-FT-001 | web/src/components/features/auth/login-form.tsx | Formulaire de connexion avec message neutre en cas de refus. |
| WEB-FT-002 | web/src/components/features/auth/registration-form.tsx | Formulaire d'inscription en plusieurs écrans (`ui/stepper`) : identifiants, attestation d'âge, CGU consultables par `legal-documents`, consentement en boutons radio (`ui/radio-group`), classement initial par `ui/sortable-list` ; validation « deux rangs distincts » par `SHD-SCH-003`. |
| WEB-FT-003 | web/src/components/features/auth/password-reset-request-form.tsx | Formulaire de demande du lien de réinitialisation. |
| WEB-FT-004 | web/src/components/features/auth/password-reset-form.tsx | Formulaire de nouveau mot de passe à partir du lien reçu. |
| WEB-FT-005 | web/src/components/features/auth/password-change-form.tsx | Formulaire de changement du mot de passe depuis le profil. |
| WEB-FT-006 | web/src/components/features/auth/consent-form.tsx | Recueil et retrait du consentement, lien vers la politique de confidentialité. |
| WEB-FT-007 | web/src/components/features/profile/profile-form.tsx | Profil facultatif (âge, poids, taille, VMA) avec bornes plausibles et mention des valeurs par défaut. |
| WEB-FT-008 | web/src/components/features/profile/favorite-sports-ranking.tsx | Classement des sports favoris. |
| WEB-FT-009 | web/src/components/features/profile/account-data-actions.tsx | Export des données et suppression du compte avec confirmation par mot de passe. |
| WEB-FT-010 | web/src/components/features/trail/trail-search-form.tsx | Critères de recherche du jour même : départ, arrivée, heure, aller simple ou aller-retour, dénivelé, difficulté maximale. |
| WEB-FT-011 | web/src/components/features/trail/route-suggestion-form.tsx | Recherche d'une trace par plage de distance ou par niveau ; niveau pré-rempli depuis la VMA ou le niveau par défaut signalé, modifiable ; distance et niveau mutuellement exclusifs (`SPEC-TRAIL-04` AC-3, AC-9). |
| WEB-FT-012 | web/src/components/features/trail/trail-map.tsx | Carte `react-leaflet` : fond paramétré, tracé, sentiers, points d'eau, attribution. |
| WEB-FT-013 | web/src/components/features/trail/itinerary-summary.tsx | Résumé de l'itinéraire : sentiers, cotation, difficulté, longueur, dénivelés, temps estimé par tronçon et total, heures de passage aller et retour, avertissement nommant chaque valeur par défaut utilisée (`R-17`) ; action d'ajustement du trajet choisi avec avertissement non bloquant de dépassement (`SPEC-TRAIL-02` AC-4, AC-6). |
| WEB-FT-014 | web/src/components/features/trail/trail-status-list.tsx | État de chaque sentier emprunté avec sa date, état forcé et sentiers désactivés. |
| WEB-FT-015 | web/src/components/features/trail/blocking-constraints-panel.tsx | Contraintes bloquantes nommées et parcours proche réalisable. |
| WEB-FT-016 | web/src/components/features/trail/advised-route-card.tsx | Trajet conseillé, éventuel changement de secteur, message d'indisponibilité hors panel. |
| WEB-FT-017 | web/src/components/features/calc/verdict-card.tsx | Verdict, critères qui posent problème, mentions « verdict incomplet » et « indicatif ». |
| WEB-FT-018 | web/src/components/features/calc/supplies-panel.tsx | Quantités d'eau et de nourriture, arrondies à l'affichage, avertissement « quantités non personnalisées ». |
| WEB-FT-019 | web/src/components/features/calc/equipment-list.tsx | Liste d'équipement et motifs de chaque article. |
| WEB-FT-020 | web/src/components/features/calc/water-points-list.tsx | Points d'eau à titre indicatif avec avertissement. |
| WEB-FT-021 | web/src/components/features/calc/explanation-text.tsx | Explication du verdict et du trajet conseillé en langage courant. |
| WEB-FT-022 | web/src/components/features/meteo/weather-timeline.tsx | Météo de chaque zone à l'heure de passage, aller et retour affichés séparément. |
| WEB-FT-023 | web/src/components/features/meteo/forecast-days.tsx | Prévisions heure par heure et par jour sur 3 jours. |
| WEB-FT-024 | web/src/components/features/meteo/freshness-notice.tsx | Date de mise à jour et message d'indisponibilité ou de péremption par secteur. |
| WEB-FT-025 | web/src/components/features/peche/fishing-search-form.tsx | Saisie du créneau sur place et du point de départ du jour même. |
| WEB-FT-026 | web/src/components/features/peche/fishing-spot-card.tsx | Spot recommandé : critères justifiés, critères retirés faute de source, distance, alertes. |
| WEB-FT-027 | web/src/components/features/peche/spot-forecast.tsx | Prévisions météo et marines d'un spot, avec marée présentée comme estimation. |
| WEB-FT-028 | web/src/components/features/comp/comparator-result.tsx | Score comparatif, justification, cas « aucune sortie recommandée ». |
| WEB-FT-029 | web/src/components/features/gpx/gpx-export-panel.tsx | Validation du tracé (confirmation si sentier fermé ou verdict non favorable) et téléchargement du `.gpx`. |
| WEB-FT-030 | web/src/components/features/alerts/active-alerts.tsx | Alertes en cours d'un sentier ou d'un spot. |
| WEB-FT-031 | web/src/components/features/alerts/coastal-regulation-notice.tsx | Invitation à consulter la réglementation du littoral. |
| WEB-FT-032 | web/src/components/features/admin/trail-status-form.tsx | Forçage temporaire ou permanent de l'état d'un sentier, avec motif obligatoire. |
| WEB-FT-033 | web/src/components/features/admin/admin-alert-form.tsx | Création et modification d'une alerte et de ses rattachements. |
| WEB-FT-034 | web/src/components/features/admin/admin-alert-list.tsx | Liste des alertes avec retrait. |
| WEB-FT-035 | web/src/components/features/admin/parameter-form.tsx | Modification d'un paramètre avec bornes et motif (conditionnel, revue A-01). |
| WEB-FT-036 | web/src/components/features/app-shell/offline-screen.tsx | Écran hors connexion qui invite à se reconnecter, sans donnée personnelle (`REQ-109`). |
| WEB-FT-037 | web/src/components/features/app-shell/service-unavailable-screen.tsx | Écran « service indisponible » quand le backend ne répond pas (`502` / `504`). |
| WEB-FT-038 | web/src/components/features/app-shell/install-button.tsx | Bouton d'installation quand le navigateur le permet, aide pour iOS et Firefox. |
| WEB-FT-039 | web/src/components/features/app-shell/main-navigation.tsx | Navigation principale mobile ; aucune entrée d'administration (elle est dans le profil, `ECR-CPT-05`). |
| WEB-FT-040 | web/src/components/features/auth/legal-documents.tsx | CGU et politique de confidentialité avec la version en vigueur (`WEB-CST-004`), ouvrables depuis l'inscription sans perte de la saisie (bouton « Revenir à l'inscription »), depuis la page légale et depuis le profil (`SPEC-AUTH-01` AC-9, AC-11). |
<!-- SIGNATURE-INVENTORY-END -->

---

## 4. Spécifications Extérieures des Contrats & Rôles

- **Carte :** `trail-map.tsx` utilise `react-leaflet` directement (JSX), avec l'initialisation de `libs/map/leaflet-setup.lib.ts`. Les tuiles ne sont jamais mises en cache par le Service Worker (`ADR-006`). Sur mobile, la carte a une hauteur fixe pour laisser défiler la page.
- **Alertes partout où un sentier ou un spot est nommé :** `active-alerts.tsx` est utilisé par la page sentier, la page spot, le résultat trail, le trajet conseillé et la recommandation pêche (`R-11`, `SPEC-ADMIN-04`).
- **Arrondis à l'affichage :** temps et quantités sont arrondis dans les composants par `shared/src/utils/display-rounding.utils.ts` ; l'API renvoie des valeurs exactes (`ADR-008` point 4).
- **CGU et politique de confidentialité :** `legal-documents.tsx` affiche le texte de `WEB-CST-004` et la version en vigueur importée de `shared/` ; il est utilisé par `registration-form.tsx`, la page légale et la page du profil, sans qu'un composant importe une page (`SPEC-AUTH-01` AC-9, AC-11).
- **Garde visuelle seulement :** masquer l'entrée d'administration du profil n'est pas une protection ; le serveur refuse `403` (`ADR-004`).
- **Écrans hors connexion et service indisponible :** distincts entre eux et distincts du message par secteur d'une source en panne (`SPEC-ARCH-06` cas limite 1).

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`components/ui/` (N6)** | `shared/` (constantes, types), N0–N1, autres composants `ui/`, hooks natifs de React | `libs/`, `config/`, `services/`, `api/`, `stores/`, `hooks/` (N5), N7 à N10 | `components/features/`, `layouts/`, `pages/`, `app/` | `CASE-ARCH-03` |
| **`components/features/` (N7)** | `shared/`, N0–N6, autres composants `features/` sans cycle, `react-leaflet` | `layouts/`, `pages/`, `app/` | `layouts/`, `pages/`, `app/` | `CASE-ARCH-03` |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice de Traçabilité

| ID Fichier | Specs couvertes | ADRs liés | CASEs associés |
| :--- | :--- | :--- | :--- |
| `WEB-UI-001..014` | `SPEC-ARCH-06` AC-1, `REQ-101`, `SPEC-AUTH-05` AC-1 (`WEB-UI-012`) | `ADR-006` | `CASE-ARCH-20`, `CASE-AUTH-27` |
| `WEB-FT-001..006`, `WEB-FT-040` | `SPEC-AUTH-01..05`, `SPEC-AUTH-11` | `ADR-004` | `CASE-AUTH-01..32`, `CASE-AUTH-49`, `CASE-AUTH-51`, `CASE-AUTH-55..59` |
| `WEB-FT-007..009` | `SPEC-AUTH-06`, `SPEC-AUTH-07`, `SPEC-AUTH-09`, `SPEC-AUTH-10` | `ADR-004`, `ADR-006` | `CASE-AUTH-33..38`, `CASE-AUTH-41..48` |
| `WEB-FT-010..011` | `SPEC-TRAIL-01`, `SPEC-TRAIL-04` | `ADR-007` | `CASE-TRAIL-01..05`, `CASE-TRAIL-14..17`, `CASE-TRAIL-52` |
| `WEB-FT-012..014` | `SPEC-TRAIL-02`, `SPEC-TRAIL-05`, `SPEC-TRAIL-06`, `SPEC-CALC-01`, `SPEC-CALC-02` (`WEB-FT-013`) | `ADR-006`, `ADR-007` | `CASE-TRAIL-06..10`, `CASE-TRAIL-18..25`, `CASE-TRAIL-56`, `CASE-CALC-01..08` |
| `WEB-FT-015` | `SPEC-TRAIL-03` | `ADR-007` | `CASE-TRAIL-11..13` |
| `WEB-FT-016` | `SPEC-TRAIL-07` | `ADR-007` | `CASE-TRAIL-26..32` |
| `WEB-FT-017..021` | `SPEC-CALC-03..07`, `SPEC-CALC-01`, `SPEC-CALC-02` (`WEB-FT-018`) | `ADR-008`, `ADR-009` | `CASE-CALC-09..32` |
| `WEB-FT-022..024` | `SPEC-METEO-03`, `SPEC-METEO-04`, `SPEC-METEO-06` | `ADR-005` | `CASE-METEO-11..18`, `CASE-METEO-25..31` |
| `WEB-FT-025..027` | `SPEC-PECHE-01..03` | `ADR-005` | `CASE-PECHE-01..03` |
| `WEB-FT-028` | `SPEC-COMP-01..03` | `ADR-008` | `CASE-COMP-01..03` |
| `WEB-FT-029` | `SPEC-GPX-01`, `SPEC-GPX-02` | `ADR-010` | `CASE-GPX-01..15` |
| `WEB-FT-030..031` | `SPEC-ADMIN-04`, `SPEC-TRAIL-08`, `R-11`, `REQ-027` | — | `CASE-ADMIN-04`, `CASE-TRAIL-46..49` |
| `WEB-FT-032..035` | `SPEC-ADMIN-02`, `SPEC-ADMIN-03`, `SPEC-ARCH-05` | `ADR-003`, `ADR-004` | `CASE-ADMIN-02..04` |
| `WEB-FT-036..037` | `SPEC-ARCH-06` AC-2, `REQ-109` | `ADR-006` | `CASE-ARCH-21` |
| `WEB-FT-038` | `SPEC-ARCH-06` AC-1, `REQ-101` | `ADR-006` | `CASE-ARCH-20` |
| `WEB-FT-039` | `SPEC-ADMIN-01` | `ADR-004` | `CASE-ADMIN-01` |

### 6.2 Sceau Formel d'Attestation

Ce document fixe l'inventaire cible des composants du frontend : 54 fichiers (`WEB-UI-001..014`, `WEB-FT-001..040`). Le code n'existe pas encore. L'étanchéité de `components/ui/` vis-à-vis des hooks et de l'API (`CASE-ARCH-03`) et l'affichage mobile (`CASE-ARCH-20`) seront vérifiés dès la création des fichiers.

*Document proposé pour les composants du frontend (`web/src/components/`), en attente de validation collégiale.*
