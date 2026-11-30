# Signature de Domaine — `server/src/services/` (Backend N3 : Réunification et orchestration)

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Domaine :** `SERVER-SERVICES`  
**Couche DAG :** Étage 2C — N3 `services/`  
**Peut importer :** `shared/`, `server/src/types/`, `utils/`, `domain/`, `libs/` *(types et valeurs reçues par injection)*, `config/`  
**Peut être importé par :** `server/src/controllers/`, `server/src/middlewares/`, `server/src/app.ts`, `server/src/index.ts`, `server/src/cli/`  
**Référentiel :** [`signature.md`](./signature.md), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-04`, `SPEC-ARCH-05`), toutes les specs de domaine (`AUTH`, `REF`, `METEO`, `TRAIL`, `CALC`, `GPX`, `PECHE`, `COMP`, `ADMIN`), [`ADR-003`](../adr/ADR-003-parametrage-externalise.md) à [`ADR-011`](../adr/ADR-011-strategie-tests-tdd.md).

---

## 1. Contexte, Rôle & Principes Directeurs

`server/src/services/` porte les **cas d'usage** du backend. Un service lit ce dont il a besoin par les ports (dépôts, sources, horloge), construit le contexte complet, appelle les moteurs purs de `domain/` et renvoie un résultat conforme aux schémas de `shared/`. Il ignore le protocole HTTP : ni `req`, ni `res`, ni cookie.

### 1.1 Principes d'Ingénierie & Règles d'Or

1. **Dépendances par injection (`SPEC-ARCH-04` AC-1) :** chaque service est une fabrique qui reçoit ses ports, son journaliseur, son horloge et la configuration validée. Aucun service n'instancie un connecteur ni ne lit `libs/env/`, sauf `startup-config.service.ts`, qui reçoit le lecteur d'environnement par injection depuis `index.ts` (port `SRV-TYP-013`).
2. **Instant unique par opération :** un service lit `Horloge.maintenant()` une seule fois au début d'une opération et passe cette valeur aux moteurs (`ADR-011` point 6).
3. **Jeu de paramètres figé par calcul :** les paramètres sont lus au début d'un calcul et ne changent pas pendant celui-ci (`ADR-003` point 5).
4. **Les écrans lisent le cache, jamais les sources (`ADR-005` point 1) :** seule la collecte planifiée appelle les sources externes.
5. **Données personnelles par la session :** un service qui touche aux données d'un compte reçoit l'identifiant du compte de la session, jamais un identifiant fourni par la requête (`ADR-004`, `REQ-105`).
6. **Aucun cycle entre services :** les sous-dossiers suivent l'ordre du micro-DAG ci-dessous ; deux services d'un même sous-dossier ne s'importent pas en boucle (`SPEC-ARCH-01` cas limite 6).

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Micro)

### 2.1 Positionnement dans le DAG Macro

```text
   ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
   │   domain/    │     │    libs/     │     │   config/    │   N2
   └──────┬───────┘     └──────┬───────┘     └──────┬───────┘
          └────────────────────┼────────────────────┘
                     ┌─────────▼─────────┐
                     │   services/ (N3)  │   réunifie domain + libs + config
                     └─────────┬─────────┘
                  ┌────────────┴────────────┐
           ┌──────▼───────┐          ┌──────▼───────┐
           │ controllers/ │          │ middlewares/ │   N4
           └──────────────┘          └──────────────┘
```

### 2.2 Micro-DAG Intra-Couche (Ordre Topologique Strict)

$$\text{config} \prec (\text{auth} \parallel \text{referential}) \prec (\text{admin} \parallel \text{meteo}) \prec \text{calc} \prec (\text{trail} \parallel \text{peche}) \prec (\text{comp} \parallel \text{gpx})$$

```text
 S0                 ┌───────────┐
                    │  config/  │  configuration au démarrage, tables de règles, paramètres
                    └─────┬─────┘
              ┌───────────┴───────────┐
 S1     ┌─────▼─────┐           ┌─────▼───────┐
        │   auth/   │           │ referential/│  comptes et sessions · import, graphe en mémoire
        └─────┬─────┘           └─────┬───────┘
              │         ┌─────────────┴─────┐
 S2           │   ┌─────▼─────┐       ┌─────▼─────┐
              │   │  admin/   │       │  meteo/   │  forçages, alertes · collecte, cache, lecture
              │   └─────┬─────┘       └─────┬─────┘
              └─────────┼───────────────────┘
 S3               ┌─────▼─────┐
                  │   calc/   │  contexte de calcul, évaluation d'un itinéraire, explications
                  └─────┬─────┘
              ┌─────────┴─────────┐
 S4     ┌─────▼─────┐       ┌─────▼─────┐
        │  trail/   │       │  peche/   │  recherche, suggestion, trajet conseillé, page sentier ·
        └─────┬─────┘       └─────┬─────┘  recommandation, page spot
              └─────────┬─────────┘
 S5        ┌────────────┴───┐  ┌─────────┐
           │     comp/      │  │  gpx/   │   comparateur · validation et production du GPX
           └────────────────┘  └─────────┘
```

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Schéma d'Arbre de Scène (`server/src/services/`)

```text
server/src/services/
├── config/
│   ├── startup-config.service.ts          # [SRV-SVC-001] Configuration validée au démarrage
│   ├── rule-tables.service.ts             # [SRV-SVC-002] Chargement et validation des tables de règles
│   ├── parameters.service.ts              # [SRV-SVC-003] Jeu de paramètres courant et modification
│   └── public-settings.service.ts         # [SRV-SVC-004] Réglages publics pour le frontend
├── auth/
│   ├── registration.service.ts            # [SRV-SVC-005] Inscription
│   ├── password-verification.service.ts   # [SRV-SVC-006] Vérification unique du mot de passe et blocage
│   ├── login.service.ts                   # [SRV-SVC-007] Connexion et déconnexion
│   ├── password-reset.service.ts          # [SRV-SVC-008] Réinitialisation du mot de passe
│   ├── password-change.service.ts         # [SRV-SVC-009] Changement du mot de passe authentifié
│   ├── session-account.service.ts         # [SRV-SVC-010] Relecture du compte et des rôles à chaque requête
│   ├── profile.service.ts                 # [SRV-SVC-011] Profil facultatif et classement des sports
│   ├── consent.service.ts                 # [SRV-SVC-012] Consentement et retrait
│   ├── account-export.service.ts          # [SRV-SVC-013] Export des données personnelles
│   ├── account-deletion.service.ts        # [SRV-SVC-014] Suppression du compte
│   └── admin-role.service.ts              # [SRV-SVC-015] Ajout et retrait du rôle administrateur
├── referential/
│   ├── referential-import.service.ts      # [SRV-SVC-016] Import et retrait des référentiels
│   └── trail-graph.service.ts             # [SRV-SVC-017] Graphe et découpage par zone en mémoire
├── admin/
│   ├── trail-forcing.service.ts           # [SRV-SVC-018] Forçage de l'état d'un sentier
│   └── alert.service.ts                   # [SRV-SVC-019] Alertes génériques
├── meteo/
│   ├── source-registry.service.ts         # [SRV-SVC-020] Registre des sources externes
│   ├── weather-collection.service.ts      # [SRV-SVC-021] Collecte planifiée et quotas
│   ├── rain-history-purge.service.ts      # [SRV-SVC-022] Purge de l'historique des pluies
│   └── weather-read.service.ts            # [SRV-SVC-023] Lecture du cache avec fraîcheur
├── calc/
│   ├── calculation-context.service.ts     # [SRV-SVC-024] Construction du contexte complet des moteurs
│   ├── itinerary-assessment.service.ts    # [SRV-SVC-025] Évaluation complète d'un itinéraire
│   └── explanation.service.ts             # [SRV-SVC-026] Texte type et option IA
├── trail/
│   ├── trail-search.service.ts            # [SRV-SVC-027] Recherche départ → arrivée et ajustement
│   ├── route-suggestion.service.ts        # [SRV-SVC-028] Suggestion par distance ou par niveau
│   ├── advised-route.service.ts           # [SRV-SVC-029] Trajet conseillé
│   └── trail-page.service.ts              # [SRV-SVC-030] Page d'un sentier
├── peche/
│   ├── fishing-recommendation.service.ts  # [SRV-SVC-031] Recommandation de spots
│   └── spot-page.service.ts               # [SRV-SVC-032] Page d'un spot et ses prévisions
├── comp/
│   └── comparator.service.ts              # [SRV-SVC-033] Comparateur trail / pêche
└── gpx/
    ├── track-validation.service.ts        # [SRV-SVC-034] Validation du tracé retenu
    └── gpx-export.service.ts              # [SRV-SVC-035] Production et validation du fichier GPX
```

### 3.2 Tableau Normalisé des Fichiers du Module

<!-- SIGNATURE-INVENTORY-START -->
| fileId | filepath | file description |
| :--- | :--- | :--- |
| SRV-SVC-001 | server/src/services/config/startup-config.service.ts | Réunit lecture brute (`libs/`, valeurs brutes reçues par injection depuis `index.ts` par le port `SRV-TYP-013`) et schémas (`config/`) au démarrage : refus bloquant motivé (configuration invalide, zones qui se chevauchent), signalement non bloquant des zones référencées mais absentes (journal et rapport), configuration figée. |
| SRV-SVC-002 | server/src/services/config/rule-tables.service.ts | Chargement et validation des tables de règles au démarrage ; une table invalide empêche le démarrage. |
| SRV-SVC-003 | server/src/services/config/parameters.service.ts | Fourniture du jeu de paramètres courant au début de chaque calcul (lecture non conditionnelle) ; au démarrage, après la création du pool, contrôle de complétude et de cohérence du jeu lu contre `parameter-catalog.config.ts`, refus bloquant motivé ; modification par l'administrateur avec historique (seule partie conditionnelle, revue A-01). |
| SRV-SVC-004 | server/src/services/config/public-settings.service.ts | Réglages publics servis au frontend : fonds de carte (adresse, attribution, zoom maximal) et mentions des sources. |
| SRV-SVC-005 | server/src/services/auth/registration.service.ts | Inscription : âge minimal, CGU, consentement et classement initial, hachage du mot de passe, rôle `utilisateur` ; l'inscription réussie renvoie le compte, le contrôleur régénère la session. |
| SRV-SVC-006 | server/src/services/auth/password-verification.service.ts | Point d'entrée unique de vérification du mot de passe (connexion, suppression, changement) : refus pendant le blocage, compteur d'échecs, hachage factice pour un identifiant inconnu. |
| SRV-SVC-007 | server/src/services/auth/login.service.ts | Connexion avec message neutre et déconnexion ; renvoie le compte à placer en session sans toucher au cookie. |
| SRV-SVC-008 | server/src/services/auth/password-reset.service.ts | Demande de réinitialisation (réponse identique, envoi non attendu), jeton unique remplacé à chaque demande, confirmation qui lève le blocage. |
| SRV-SVC-009 | server/src/services/auth/password-change.service.ts | Changement du mot de passe depuis le profil, après vérification du mot de passe actuel ; supprime le jeton de réinitialisation. |
| SRV-SVC-010 | server/src/services/auth/session-account.service.ts | Relecture du compte et de ses rôles à chaque requête ; compte absent = session invalide. |
| SRV-SVC-011 | server/src/services/auth/profile.service.ts | Lecture et modification du profil facultatif et du classement des sports favoris du compte de la session. |
| SRV-SVC-012 | server/src/services/auth/consent.service.ts | Recueil et retrait du consentement ; le retrait efface réellement les quatre valeurs du profil. |
| SRV-SVC-013 | server/src/services/auth/account-export.service.ts | Export JSON des données personnelles du compte de la session, sans haché ni jeton. |
| SRV-SVC-014 | server/src/services/auth/account-deletion.service.ts | Suppression du compte après vérification du mot de passe : données, rôles, jetons et sessions dans une même transaction ; refus pour un compte administrateur. |
| SRV-SVC-015 | server/src/services/auth/admin-role.service.ts | Ajout et retrait du rôle `administrateur` sur un compte existant, appelé uniquement par la commande en ligne de l'équipe. |
| SRV-SVC-016 | server/src/services/referential/referential-import.service.ts | Import des référentiels : validation des fichiers, contrôles de cohérence, écriture transactionnelle, compte rendu affiché et écrit. |
| SRV-SVC-017 | server/src/services/referential/trail-graph.service.ts | Construction au démarrage du graphe des sentiers et de leur découpage en tronçons par zone, conservés en mémoire jusqu'au redémarrage. |
| SRV-SVC-018 | server/src/services/admin/trail-forcing.service.ts | Forçage temporaire ou permanent de l'état d'un sentier, avec auteur, date et motif journalisés. |
| SRV-SVC-019 | server/src/services/admin/alert.service.ts | Création, modification et retrait des alertes génériques rattachées à des sentiers ou des spots. |
| SRV-SVC-020 | server/src/services/meteo/source-registry.service.ts | Registre des sources : pour chaque source, ses types de données et ses secteurs ; base de la matrice de pannes de `REQ-103`. |
| SRV-SVC-021 | server/src/services/meteo/weather-collection.service.ts | Collecte planifiée par source, zone et spot au rythme des mises à jour, contrôle du quota avant appel, écriture datée du cache et de l'historique des pluies. |
| SRV-SVC-022 | server/src/services/meteo/rain-history-purge.service.ts | Purge de l'historique des pluies au-delà de la durée de conservation paramétrée. |
| SRV-SVC-023 | server/src/services/meteo/weather-read.service.ts | Lecture du cache avec état de fraîcheur par secteur : prévisions 3 jours, vigilances, données marines, messages d'indisponibilité. |
| SRV-SVC-024 | server/src/services/calc/calculation-context.service.ts | Construction du contexte complet des moteurs : instant, paramètres, tables, profil effectif, données datées, forçages, coucher du soleil. |
| SRV-SVC-025 | server/src/services/calc/itinerary-assessment.service.ts | Évaluation d'un itinéraire : heures de passage, météo au passage, état des sentiers, quantités, équipement, points d'eau, verdict et explication ; appelé par `trail-search.service.ts` (`SRV-SVC-027`) et `advised-route.service.ts` (`SRV-SVC-029`). |
| SRV-SVC-026 | server/src/services/calc/explanation.service.ts | Rédaction du texte type, puis reformulation optionnelle par l'IA locale avec délai, contrôle de fidélité et repli sur le texte type. |
| SRV-SVC-027 | server/src/services/trail/trail-search.service.ts | Recherche départ → arrivée du jour même, contraintes bloquantes et parcours proche, ajustement du trajet choisi ; appelle `itinerary-assessment.service.ts` (`SRV-SVC-025`) et renvoie l'itinéraire avec ses résultats (`SHD-SCH-006`, `SHD-SCH-007`) ; lit les alertes en cours des sentiers empruntés par le service d'alertes (`SRV-SVC-019`). |
| SRV-SVC-028 | server/src/services/trail/route-suggestion.service.ts | Suggestion d'une trace par plage de distance ou par niveau de l'utilisateur. |
| SRV-SVC-029 | server/src/services/trail/advised-route.service.ts | Trajet conseillé sur le panel pilote, éventuellement dans un autre secteur ; appelle `itinerary-assessment.service.ts` (`SRV-SVC-025`) et renvoie l'itinéraire avec ses résultats ; lit les alertes en cours des sentiers empruntés par le service d'alertes (`SRV-SVC-019`) ; le message d'indisponibilité hors panel est décidé par `SRV-DOM-048`, le service le transmet. |
| SRV-SVC-030 | server/src/services/trail/trail-page.service.ts | Page d'un sentier : cotation, état et sa date, points d'eau, alertes en cours. |
| SRV-SVC-031 | server/src/services/peche/fishing-recommendation.service.ts | Recommandation des spots pour le créneau du jour même et le point de départ, avec critères justifiés et alertes. |
| SRV-SVC-032 | server/src/services/peche/spot-page.service.ts | Page d'un spot : prévisions consultables, données marines datées, alertes et invitation réglementaire du littoral. |
| SRV-SVC-033 | server/src/services/comp/comparator.service.ts | Comparateur du jour même entre les sentiers pilotes proches et la pêche, à partir des verdicts et scores calculés. |
| SRV-SVC-034 | server/src/services/gpx/track-validation.service.ts | Validation du tracé retenu : relecture de l'état et du verdict, confirmation exigée, description du tracé à conserver en session. |
| SRV-SVC-035 | server/src/services/gpx/gpx-export.service.ts | Production du fichier à chaque téléchargement : relecture de l'état, géométrie lue dans le référentiel, simplification, écriture XML, validation XSD avant remise. |
<!-- SIGNATURE-INVENTORY-END -->

---

## 4. Spécifications Extérieures des Contrats & Rôles

- **Refus au démarrage :** `startup-config.service.ts`, `rule-tables.service.ts` et le contrôle de complétude et de cohérence du jeu de paramètres de `parameters.service.ts` (après création du pool, contre `parameter-catalog.config.ts`) sont appelés une seule fois par `index.ts`, avant l'écoute HTTP. Un refus arrête le processus avec un motif explicite (`SPEC-ARCH-05` AC-2, cas limites 2 et 3 ; `ADR-003` point 2) ; un signalement (zone référencée mais absente) laisse démarrer (`SPEC-ARCH-05` AC-3).
- **Collecte et matrice des pannes :** le registre des sources (`source-registry.service.ts`) est la référence du test d'intégration qui coupe et périme chaque source sur chaque secteur (`ADR-011` point 11). Une source ajoutée sans scénario fait échouer ce test.
- **Mot de passe refusé ≠ session absente :** les services d'authentification distinguent « mot de passe incorrect » (refus métier) de « session invalide ». Le contrôleur ne doit renvoyer `401` que dans le second cas, car le frontend purge tout sur `401` (revue de cohérence, point A-11).
- **Résultats de calcul :** la recherche, l'ajustement et le trajet conseillé appellent `itinerary-assessment.service.ts` ; la réponse est l'itinéraire (`SHD-SCH-006`) qui embarque ses résultats (`SHD-SCH-007`) et les alertes en cours de ses sentiers. Aucune route nouvelle.
- **Tracé validé :** `track-validation.service.ts` renvoie une description du tracé (type, arêtes et sens, positions projetées, aller-retour, empreinte des critères) ; c'est le contrôleur qui la range dans la session. Aucune géométrie n'est copiée (`ADR-010` point 1).
- **Écran de paramètres conditionnel :** la partie « modification » de `parameters.service.ts` (seule partie conditionnelle : la lecture et le contrôle de démarrage ne le sont pas) n'existe que si l'option C d'`ADR-003` est confirmée (revue de cohérence, point A-01).
- **Option IA :** `explanation.service.ts` ne transmet à l'IA que les faits d'explication et le texte type ; la réponse de l'API n'attend jamais plus que le délai paramétré (`ADR-009` point 8, `SPEC-CALC-07` AC-3).

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`services/` (global)** | `shared/`, `types/`, `utils/`, `domain/` (par les `index.ts` de ses sous-domaines), `libs/`, `config/` | `controllers/`, `middlewares/`, `routes/`, `app.ts`, `index.ts`, tout module Node.js d'I/O, `process.env`, `express` | `controllers/`, `middlewares/`, `app.ts`, `index.ts`, `cli/` | `CASE-ARCH-04`, `CASE-ARCH-09`, `CASE-ARCH-13` |
| **`services/config/` (S0)** | Couches N0 à N2 | Tout autre sous-dossier de `services/` | Tous les sous-dossiers S1 à S5, `index.ts` | `CASE-ARCH-16..18` |
| **`services/<S1..S5>/`** | Couches N0 à N2, sous-dossiers de niveau strictement inférieur | Sous-dossiers de même niveau ou supérieurs | Sous-dossiers de niveau supérieur, N4 à N6 | `SPEC-ARCH-01` cas limite 6 |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice de Traçabilité

| ID Fichier | Specs couvertes | ADRs liés | CASEs associés |
| :--- | :--- | :--- | :--- |
| `SRV-SVC-001` | `SPEC-ARCH-04`, `SPEC-ARCH-05`, `SPEC-METEO-02` | `ADR-003` | `CASE-ARCH-16..18`, `CASE-METEO-33` |
| `SRV-SVC-002` | `SPEC-CALC-08` | `ADR-008` | `CASE-CALC-33..36` |
| `SRV-SVC-003` | `SPEC-ARCH-05`, `REQ-115` | `ADR-003` | `CASE-ARCH-16`, `CASE-ARCH-17`, `CASE-ARCH-19` |
| `SRV-SVC-004` | `SPEC-ARCH-06`, `SPEC-METEO-01` | `ADR-005`, `ADR-006` | `CASE-METEO-01..06` |
| `SRV-SVC-005` | `SPEC-AUTH-01` | `ADR-004` | `CASE-AUTH-01..08`, `CASE-AUTH-49..51` |
| `SRV-SVC-006` | `SPEC-AUTH-04` | `ADR-004` | `CASE-AUTH-20..26`, `CASE-AUTH-53` |
| `SRV-SVC-007` | `SPEC-AUTH-02` | `ADR-004` | `CASE-AUTH-09..14`, `CASE-AUTH-52` |
| `SRV-SVC-008` | `SPEC-AUTH-03` | `ADR-004` | `CASE-AUTH-15..19` |
| `SRV-SVC-009` | `SPEC-AUTH-11` | `ADR-004` | `CASE-AUTH-55..59`, `CASE-AUTH-61` |
| `SRV-SVC-010` | `SPEC-AUTH-08`, `SPEC-AUTH-10` AC-4, `REQ-106` | `ADR-004` | `CASE-AUTH-39`, `CASE-AUTH-40`, `CASE-ADMIN-01` |
| `SRV-SVC-011` | `SPEC-AUTH-06`, `SPEC-AUTH-07` | `ADR-004` | `CASE-AUTH-33..38` |
| `SRV-SVC-012` | `SPEC-AUTH-05` | `ADR-004` | `CASE-AUTH-27..32` |
| `SRV-SVC-013` | `SPEC-AUTH-09` | `ADR-004` | `CASE-AUTH-41..44` |
| `SRV-SVC-014` | `SPEC-AUTH-10` | `ADR-004` | `CASE-AUTH-45..48`, `CASE-AUTH-54`, `CASE-AUTH-60`, `CASE-AUTH-62` |
| `SRV-SVC-015` | `SPEC-ADMIN-01` | `ADR-004` | `CASE-ADMIN-01` |
| `SRV-SVC-016` | `SPEC-REF-04`, `SPEC-REF-05` | `ADR-007` | `CASE-REF-14..30` |
| `SRV-SVC-017` | `SPEC-REF-01`, `SPEC-METEO-02`, `SPEC-REF-06` | `ADR-007` (écart `ADR-002`) | `CASE-REF-01..05`, `CASE-REF-31..37` |
| `SRV-SVC-018` | `SPEC-ADMIN-02`, `R-08` | `ADR-004` | `CASE-ADMIN-02` |
| `SRV-SVC-019` | `SPEC-ADMIN-03`, `SPEC-ADMIN-04` | `ADR-004` | `CASE-ADMIN-03`, `CASE-ADMIN-04` |
| `SRV-SVC-020..021` | `SPEC-METEO-01`, `SPEC-ARCH-11`, `REQ-103` | `ADR-005`, `ADR-011` | `CASE-METEO-01..06`, `CASE-ARCH-37` |
| `SRV-SVC-022` | `SPEC-METEO-05` | `ADR-002`, `ADR-005` | `CASE-METEO-19..24` |
| `SRV-SVC-023` | `SPEC-METEO-03`, `SPEC-METEO-06` | `ADR-005` | `CASE-METEO-11..15`, `CASE-METEO-25..31` |
| `SRV-SVC-024` | `SPEC-CALC-08`, `R-17` | `ADR-008` | `CASE-CALC-33..36` |
| `SRV-SVC-025` | `SPEC-CALC-01..06`, `SPEC-METEO-04` | `ADR-008` | `CASE-CALC-01..27`, `CASE-METEO-16..18` |
| `SRV-SVC-026` | `SPEC-CALC-07` | `ADR-009` | `CASE-CALC-28..32` |
| `SRV-SVC-027` | `SPEC-TRAIL-01..03`, `SPEC-TRAIL-05`, `SPEC-TRAIL-06`, `SPEC-ADMIN-04` | `ADR-007`, `ADR-008` | `CASE-TRAIL-01..13`, `CASE-TRAIL-18..25` |
| `SRV-SVC-028` | `SPEC-TRAIL-04` | `ADR-007` | `CASE-TRAIL-14..17`, `CASE-TRAIL-33`, `CASE-TRAIL-41`, `CASE-TRAIL-42`, `CASE-TRAIL-51`, `CASE-TRAIL-52` |
| `SRV-SVC-029` | `SPEC-TRAIL-05`, `SPEC-TRAIL-07`, `SPEC-ADMIN-04` | `ADR-007`, `ADR-008` | `CASE-TRAIL-26..32`, `CASE-TRAIL-36`, `CASE-TRAIL-37` |
| `SRV-SVC-030` | `SPEC-TRAIL-08`, `SPEC-ADMIN-04` | `ADR-002` | `CASE-TRAIL-46..49` |
| `SRV-SVC-031` | `SPEC-PECHE-01`, `SPEC-PECHE-02` | `ADR-005`, `ADR-008` | `CASE-PECHE-01`, `CASE-PECHE-02` |
| `SRV-SVC-032` | `SPEC-PECHE-03`, `SPEC-ADMIN-04` | `ADR-005` | `CASE-PECHE-03`, `CASE-ADMIN-04` |
| `SRV-SVC-033` | `SPEC-COMP-01..03` | `ADR-008` | `CASE-COMP-01..03` |
| `SRV-SVC-034` | `SPEC-GPX-01` | `ADR-010` | `CASE-GPX-01..06` |
| `SRV-SVC-035` | `SPEC-GPX-02`, `SPEC-GPX-03` | `ADR-010` | `CASE-GPX-07..21` |

### 6.2 Sceau Formel d'Attestation

Ce document fixe l'inventaire cible des cas d'usage du backend : 35 fichiers (`SRV-SVC-001..035`) répartis en neuf sous-dossiers ordonnés de S0 à S5. Le code n'existe pas encore. L'injection des dépendances (`CASE-ARCH-13`), l'absence d'I/O directe (`CASE-ARCH-09`) et l'absence de cycle (`CASE-ARCH-04`) seront vérifiées dès la création des fichiers.

*Document proposé pour les services du backend (`server/src/services/`), en attente de validation collégiale.*
