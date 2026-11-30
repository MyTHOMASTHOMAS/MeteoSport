# Signature de Domaine — `server/src/routes/` & racine `server/src/` (Backend N5–N6 : Registre des routes et Composition Root)

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Domaine :** `SERVER-ROOT`  
**Couche DAG :** Étage 2C — N5 `routes/`, N6 `app.ts`, `dependencies.ts`, `index.ts`, `cli/`  
**Peut importer :** `routes/` → `shared/`, `types/`, `controllers/`, `middlewares/` ; racine → toutes les couches de `server/src/`  
**Peut être importé par :** `routes/` → racine uniquement ; `dependencies.ts` → `app.ts`, `index.ts`, `cli/` et les tests d'intégration ; `app.ts` → `index.ts` et les tests d'intégration (`cli/` n'importe pas `app.ts`) ; `index.ts`, `cli/` → *(personne)*  
**Référentiel :** [`signature.md`](./signature.md), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-03`, `SPEC-ARCH-04`, `SPEC-ARCH-05`, `SPEC-ARCH-09`, `SPEC-ARCH-11`), [`ADR-001`](../adr/ADR-001-architecture-stack-locale.md), [`ADR-003`](../adr/ADR-003-parametrage-externalise.md), [`ADR-004`](../adr/ADR-004-securite-auth-rgpd.md), [`ADR-005`](../adr/ADR-005-sources-gratuites-quotas-cache.md), [`ADR-007`](../adr/ADR-007-graphe-sentiers-import-routage.md), [`ADR-011`](../adr/ADR-011-strategie-tests-tdd.md).

---

## 1. Contexte, Rôle & Principes Directeurs

`server/src/routes/` déclare **toutes** les routes de l'API dans un registre unique : méthode, chemin, niveau d'accès, schéma de validation et gestionnaire. L'application monte ses routes à partir de ce registre, et le test d'accès le parcourt pour vérifier `401` / `403` / accès sur chaque route et chaque profil (`ADR-011` point 18).

La racine de `server/src/` est la **Composition Root** du backend. `ADR-011` (point 2) y impose deux fichiers distincts : `app.ts` expose `creerApplication(dependances)`, qui assemble l'application Express **sans** écouter ; `index.ts` lit la configuration, crée les vraies dépendances, écoute et démarre la collecte. Les commandes en ligne de l'équipe (`cli/`) sont d'autres points d'entrée, qui réutilisent le même assemblage.

### 1.1 Principes d'Ingénierie & Règles d'Or

1. **Registre unique (`ADR-011` point 18) :** aucune route n'est montée hors du registre ; une route sans niveau d'accès ne compile pas.
2. **Assemblage limité à la racine (écart à `SPEC-ARCH-04` AC-2, déclaré au §4.3 de [`signature.md`](./signature.md)) :** `SPEC-ARCH-04` AC-2 fait de `index.ts` l'unique Composition Root ; ici, seuls `app.ts`, `dependencies.ts`, `index.ts` et `cli/` instancient des connecteurs et des services.
3. **Démarrage explicite (`SPEC-ARCH-09`) :** seuls `index.ts` et les fichiers de `cli/` produisent un effet à l'exécution ; `app.ts` et `dependencies.ts` n'exportent que des fonctions.
4. **Pas d'I/O directe dans la racine (`SPEC-ARCH-03` AC-1) :** `index.ts` n'importe aucun module Node.js ; il enregistre `SIGINT` / `SIGTERM` par le global `process.on`.
5. **Arrêt propre (`SPEC-ARCH-04` cas limite 2) :** à `SIGTERM`, le serveur cesse d'accepter des requêtes, termine celles en cours, arrête la collecte planifiée et ferme le pool de la base.

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Micro)

### 2.1 Positionnement dans le DAG Macro

```text
         ┌──────────────┐        ┌──────────────┐
         │ controllers/ │   ∥    │ middlewares/ │   N4
         └──────┬───────┘        └──────┬───────┘
                └───────────┬───────────┘
                   ┌────────▼────────┐
                   │  routes/ (N5)   │   registre unique
                   └────────┬────────┘
   ┌────────────────────────▼─────────────────────────────┐
   │ N6 : dependencies.ts → app.ts → index.ts  ·  cli/*    │   Composition Root
   │     (peut importer toutes les couches de server/src/) │
   └───────────────────────────────────────────────────────┘
```

### 2.2 Micro-DAG Intra-Couche (Ordre Topologique Strict)

$$\text{routes/<domaine>} \prec \text{routes/route-registry} \prec \text{dependencies} \prec \text{app} \prec \text{index} \qquad \text{dependencies} \prec \text{cli}$$

```text
  routes/auth · me · trail · weather · fishing · comparator · gpx · admin · settings
                                  │
                                  ▼
                    routes/route-registry.routes.ts
                                  │
                                  ▼
       dependencies.ts ─────►  app.ts  (creerApplication, sans écoute)
         │         │              │
         ▼         │              ├───────────────────┐
    cli/*.cli.ts   │              ▼                   ▼
                   └────────►  index.ts       tests d'intégration
                          (écoute, collecte, signaux)
```

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Schéma d'Arbre de Scène

```text
server/src/
├── routes/
│   ├── auth.routes.ts                  # [SRV-RTE-001] Routes de session et d'authentification
│   ├── me.routes.ts                    # [SRV-RTE-002] Routes /api/moi
│   ├── trail.routes.ts                 # [SRV-RTE-003] Routes trail et page sentier
│   ├── weather.routes.ts               # [SRV-RTE-004] Routes météo
│   ├── fishing.routes.ts               # [SRV-RTE-005] Routes pêche et page spot
│   ├── comparator.routes.ts            # [SRV-RTE-006] Route du comparateur
│   ├── gpx.routes.ts                   # [SRV-RTE-007] Routes GPX
│   ├── admin.routes.ts                 # [SRV-RTE-008] Routes /api/admin
│   ├── settings.routes.ts              # [SRV-RTE-009] Route des réglages d'affichage
│   └── route-registry.routes.ts        # [SRV-RTE-010] Registre unique et montage
├── cli/
│   ├── migrate.cli.ts                  # [SRV-CLI-001] Migrations de schéma
│   ├── seed-parameters.cli.ts          # [SRV-CLI-002] Amorçage des paramètres
│   ├── import-referentials.cli.ts      # [SRV-CLI-003] Import des référentiels
│   └── admin-role.cli.ts               # [SRV-CLI-004] Ajout / retrait du rôle administrateur
├── dependencies.ts                     # [SRV-ROOT-001] Dépendances de production
├── app.ts                              # [SRV-ROOT-002] creerApplication(dependances)
└── index.ts                            # [SRV-ROOT-003] Démarrage réel et arrêt propre
```

### 3.2 Tableau Normalisé des Fichiers du Module

<!-- SIGNATURE-INVENTORY-START -->
| fileId | filepath | file description |
| :--- | :--- | :--- |
| SRV-RTE-001 | server/src/routes/auth.routes.ts | Définitions des routes d'état de session et d'authentification (niveau `public`, sauf déconnexion). |
| SRV-RTE-002 | server/src/routes/me.routes.ts | Définitions des routes `/api/moi/…` (niveau `utilisateur`, aucun identifiant de compte en paramètre). |
| SRV-RTE-003 | server/src/routes/trail.routes.ts | Définitions des routes de recherche trail, de trajet conseillé et de page sentier. |
| SRV-RTE-004 | server/src/routes/weather.routes.ts | Définitions des routes de prévisions météo. |
| SRV-RTE-005 | server/src/routes/fishing.routes.ts | Définitions des routes de recommandation pêche et de page spot. |
| SRV-RTE-006 | server/src/routes/comparator.routes.ts | Définition de la route du comparateur. |
| SRV-RTE-007 | server/src/routes/gpx.routes.ts | Définitions des routes de validation du tracé et de téléchargement du GPX. |
| SRV-RTE-008 | server/src/routes/admin.routes.ts | Définitions des routes `/api/admin/…` (niveau `administrateur`). |
| SRV-RTE-009 | server/src/routes/settings.routes.ts | Définition de la route des réglages d'affichage. |
| SRV-RTE-010 | server/src/routes/route-registry.routes.ts | Registre unique des routes : concaténation des définitions, montage sur le routeur Express reçu de `app.ts` par injection (typé par `http.types.ts`, sans importer `express`), avec contrôle d'accès, validation et `no-store`. |
| SRV-CLI-001 | server/src/cli/migrate.cli.ts | Commande d'exécution des migrations de schéma (outil à choisir, `ADR-002`). |
| SRV-CLI-002 | server/src/cli/seed-parameters.cli.ts | Commande d'amorçage des paramètres à partir du fichier de valeurs initiales versionné (`ADR-003` point 2). |
| SRV-CLI-003 | server/src/cli/import-referentials.cli.ts | Commande d'import et de retrait des référentiels, avec compte rendu affiché et écrit (`ADR-007` point 3). |
| SRV-CLI-004 | server/src/cli/admin-role.cli.ts | Commande d'ajout ou de retrait du rôle administrateur sur un compte existant (`ADR-004`, `docker compose exec`). |
| SRV-ROOT-001 | server/src/dependencies.ts | Fabrique des dépendances de production à partir de la configuration validée : pool, magasin de sessions, dépôts, horloge, journaliseur, sources, courriel, IA, outils GPX, hacheur de mots de passe et générateur de jetons (`SRV-TYP-010`), lecteur de fichiers et d'environnement et écrivain de rapports (`SRV-TYP-013`), planificateur (`SRV-TYP-016`). |
| SRV-ROOT-002 | server/src/app.ts | `creerApplication(dependances)` : instancie services, middlewares et contrôleurs, crée le routeur Express, monte le registre dessus et renvoie l'application Express sans l'écouter (`ADR-011` point 2). |
| SRV-ROOT-003 | server/src/index.ts | Démarrage réel : configuration validée ou refus, contrôle du jeu de paramètres (refus bloquant), tables de règles, graphe en mémoire, `creerApplication`, écoute, collecte planifiée, arrêt propre sur `SIGINT` / `SIGTERM`. |
<!-- SIGNATURE-INVENTORY-END -->

---

## 4. Spécifications Extérieures des Contrats & Rôles

- **Séquence de démarrage (`index.ts`) :**
  1. service de configuration : lecture brute (`libs/env`, fichiers), validation (`config/`), chevauchement des zones (`domain/meteo`) ; refus bloquant ou configuration figée ;
  2. création des dépendances de production (`dependencies.ts`), dont le pool de la base ;
  3. lecture du jeu de paramètres, contrôle de complétude et de cohérence contre `parameter-catalog.config.ts` (`parameters.service.ts`), refus bloquant motivé (`ADR-003` point 2, `SPEC-ARCH-05` cas limites 2 et 3) ;
  4. chargement et validation des tables de règles (refus bloquant si invalide) ;
  5. contrôle des références à des zones absentes (journal + rapport, non bloquant) ;
  6. construction du graphe et du découpage par zone en mémoire (`ADR-007`) ;
  7. `creerApplication(dependances)` puis écoute du port ;
  8. démarrage de la collecte planifiée et de la purge de l'historique des pluies ;
  9. enregistrement de `SIGINT` / `SIGTERM`.
- **Point d'entrée testable :** les tests d'intégration appellent `creerApplication` avec des doubles (horloge fixe, sources simulées, courriel en mémoire, IA simulée) et écoutent sur le port `0` (`ADR-011` point 2).
- **`trust proxy` :** activé dans `app.ts`, puisque Express tourne derrière Nginx (`ADR-004`).
- **Écarts à la spec d'architecture (à intégrer par l'équipe) :**
  - `SPEC-ARCH-01` ne nomme que `index.ts` au niveau N6 ; `app.ts` (exigé par `ADR-011` point 2), `dependencies.ts` et `cli/` y sont ajoutés ici ;
  - le suffixe `*.cli.ts` n'est pas dans la liste de `SPEC-ARCH-09` ; il est proposé pour les commandes de l'équipe ;
  - `SPEC-ARCH-09` ne cite que `index.ts`, `main.tsx` et le Service Worker comme points de démarrage ; les fichiers de `cli/` en sont aussi.

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`routes/` (N5)** | `shared/`, `types/`, `controllers/`, `middlewares/` | `domain/`, `libs/`, `config/`, `services/`, racine | `app.ts` | `CASE-ARCH-04` |
| **`dependencies.ts` (N6)** | Toutes les couches de `server/src/` | Modules Node.js d'I/O, `process.env` | `app.ts`, `index.ts`, `cli/`, tests d'intégration | `CASE-ARCH-09`, `CASE-ARCH-14` |
| **`app.ts` (N6)** | Toutes les couches de `server/src/` | Modules Node.js d'I/O, `process.env`, `cli/` | `index.ts`, tests d'intégration (pas `cli/`) | `CASE-ARCH-09`, `CASE-ARCH-14` |
| **`index.ts`, `cli/` (N6)** | Toutes les couches de `server/src/` | Modules Node.js d'I/O (global `process.on` permis), `process.env` | *(personne)* | `CASE-ARCH-09`, `CASE-ARCH-14` |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice de Traçabilité

| ID Fichier | Specs couvertes | ADRs liés | CASEs associés |
| :--- | :--- | :--- | :--- |
| `SRV-RTE-001..009` | `SPEC-AUTH-08`, `REQ-106`, `R-16` | `ADR-004`, `ADR-011` | `CASE-AUTH-39`, `CASE-AUTH-40`, `CASE-ADMIN-01` |
| `SRV-RTE-010` | `SPEC-ARCH-04`, `REQ-105`, `REQ-106` | `ADR-011` | `CASE-AUTH-39`, `CASE-AUTH-40`, `CASE-ARCH-13` |
| `SRV-CLI-001` | `SPEC-ARCH-11` | `ADR-002`, `ADR-011` | `CASE-ARCH-35` |
| `SRV-CLI-002` | `SPEC-ARCH-05` | `ADR-003` | `CASE-ARCH-16` |
| `SRV-CLI-003` | `SPEC-REF-04` | `ADR-007` | `CASE-REF-14..24` |
| `SRV-CLI-004` | `SPEC-ADMIN-01` | `ADR-004` | `CASE-ADMIN-01` |
| `SRV-ROOT-001..002` | `SPEC-ARCH-04` | `ADR-001`, `ADR-011` | `CASE-ARCH-13`, `CASE-ARCH-14` |
| `SRV-ROOT-003` | `SPEC-ARCH-04`, `SPEC-ARCH-05`, `SPEC-ARCH-11` | `ADR-001`, `ADR-003`, `ADR-005`, `ADR-007` | `CASE-ARCH-14`, `CASE-ARCH-16..18`, `CASE-ARCH-35` |

### 6.2 Sceau Formel d'Attestation

Ce document fixe l'inventaire cible du registre des routes et de la Composition Root du backend : 17 fichiers (`SRV-RTE-001..010`, `SRV-CLI-001..004`, `SRV-ROOT-001..003`). Le code n'existe pas encore. L'unicité de la Composition Root, l'arrêt propre (`CASE-ARCH-14`) et la couverture d'accès de chaque route (`ADR-011` point 18) seront vérifiés dès la création des fichiers.

*Document proposé pour la racine du backend (`server/src/`), en attente de validation collégiale.*
