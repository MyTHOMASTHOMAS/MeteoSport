# Signature de Domaine — `server/src/libs/` (Backend N2 : Connecteurs techniques et monopole des I/O)

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Domaine :** `SERVER-LIBS`  
**Couche DAG :** Étage 2C — N2 `libs/` (parallèle à `domain/` et `config/`)  
**Peut importer :** `shared/`, `server/src/types/`, `server/src/utils/`, modules Node.js, dépendances npm techniques  
**Peut être importé par :** `server/src/services/` et la racine N6 (`app.ts`, `dependencies.ts`, `index.ts`, `cli/`)  
**Référentiel :** [`signature.md`](./signature.md), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-03`, `SPEC-ARCH-04`, `SPEC-ARCH-09`), [`ADR-002`](../adr/ADR-002-persistance-donnees-spatiales.md), [`ADR-004`](../adr/ADR-004-securite-auth-rgpd.md), [`ADR-005`](../adr/ADR-005-sources-gratuites-quotas-cache.md), [`ADR-009`](../adr/ADR-009-explications-textes-types-ia.md), [`ADR-010`](../adr/ADR-010-generation-validation-gpx.md), [`ADR-011`](../adr/ADR-011-strategie-tests-tdd.md).

---

## 1. Contexte, Rôle & Principes Directeurs

`server/src/libs/` est le **seul endroit du backend qui touche le monde extérieur** : variables d'environnement, fichiers, base PostgreSQL / PostGIS, sources météo et marines, serveur SMTP (Mailpit), serveur d'IA local, hachage Argon2id, écriture et validation XML, minuteries. Chaque connecteur implémente un port de `server/src/types/` et reçoit ses réglages par injection, avec deux exceptions : `migration-runner.lib.ts` (utilisé seulement par `cli/`) et `session-store.lib.ts` (magasin `express-session` monté par `app.ts`) n'ont pas de port et sont consommés directement par la racine N6. Un port peut être implémenté par plusieurs connecteurs ; `dependencies.ts` assemble l'objet complet.

### 1.1 Principes d'Ingénierie & Règles d'Or

1. **Monopole des I/O (`SPEC-ARCH-03` AC-1) :** les modules Node.js d'I/O ou système (`fs`, `path`, `http`, `crypto`, `process`…) ne sont importés nulle part ailleurs dans `server/src/`.
2. **Monopole de l'environnement (`SPEC-ARCH-03` AC-2) :** `process.env` et `process.cwd()` ne sont lus que par `libs/env/env-reader.lib.ts`.
3. **Aveugles au métier (`SPEC-ARCH-03` AC-3) :** aucun import de `domain/` ni de `config/`. Un dépôt connaît les tables qu'il lit ou écrit, jamais une règle de décision (pas de calcul de verdict, de blocage ou de fraîcheur en SQL).
4. **Pas d'effet de bord à l'import (`SPEC-ARCH-09`) :** aucune connexion, minuterie ou lecture de fichier au chargement d'un module. Tout démarre par un appel explicite depuis `index.ts`.
5. **Pas d'horloge SQL (`ADR-011` point 6) :** aucune requête n'utilise `now()` de PostgreSQL pour une comparaison métier ; l'instant est passé en paramètre. Seule exception : l'expiration des sessions gérée par `connect-pg-simple`.

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Micro)

### 2.1 Positionnement dans le DAG Macro

```text
       ┌──────────────────────────────────────────┐
       │  shared/  ·  server/src/types/  ·  utils/ │
       └──────────────────────▲───────────────────┘
                              │
   ┌──────────────────┐  ┌────┴─────────────┐  ┌──────────────────┐
   │     domain/      │ ✗│      libs/       │ ✗│     config/      │
   └──────────────────┘  │ I/O, implémente  │  └──────────────────┘
                         │ les ports (N2)   │
                         └────────▲─────────┘
                                  │ (injection depuis index.ts)
                       ┌──────────┴──────────┐
                       │   services/ (N3)    │
                       └─────────────────────┘
```

### 2.2 Micro-DAG Intra-Couche (Ordre Topologique Strict)

$$(\text{env} \parallel \text{clock} \parallel \text{logging} \parallel \text{fs} \parallel \text{crypto} \parallel \text{mail} \parallel \text{ai} \parallel \text{gpx} \parallel \text{scheduler}) \quad ; \quad \text{db/pg-pool} \prec \text{db/*} \quad ; \quad \text{sources/http-json} \prec \text{sources/*.provider}$$

```text
  Feuilles indépendantes (aucun import entre dossiers de libs/) :
  env/ · clock/ · logging/ · fs/ · crypto/ · mail/ · ai/ · gpx/ · scheduler/

  ┌───────────────────┐            ┌─────────────────────┐
  │  db/pg-pool.lib   │            │ sources/http-json   │
  └─────────┬─────────┘            └──────────┬──────────┘
            ▼                                 ▼
  ┌───────────────────┐            ┌─────────────────────┐
  │ db/*.repository   │            │ sources/*.provider  │
  │ db/session-store  │            │ (Open-Meteo ×2,     │
  │ db/migration-run. │            │  vigilance MF)      │
  └───────────────────┘            └─────────────────────┘
```

> **Garantie d'acyclicité :** un dossier de `libs/` n'importe jamais un autre dossier de `libs/`. Le journaliseur et l'horloge sont **injectés** dans les connecteurs qui en ont besoin, jamais importés.

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Schéma d'Arbre de Scène (`server/src/libs/`)

```text
server/src/libs/
├── env/
│   └── env-reader.lib.ts                  # [SRV-LIB-001] Lecture brute de process.env et process.cwd() (port d'environnement)
├── clock/
│   └── system-clock.lib.ts                # [SRV-LIB-002] Horloge système (seul Date.now() du backend)
├── logging/
│   └── structured-logger.lib.ts           # [SRV-LIB-003] Journaliseur JSON avec masquage
├── fs/
│   ├── data-file-reader.lib.ts            # [SRV-LIB-004] Lecture des fichiers de données
│   └── report-writer.lib.ts               # [SRV-LIB-005] Écriture des rapports fichier
├── db/
│   ├── pg-pool.lib.ts                     # [SRV-LIB-006] Pool PostgreSQL, transactions, fermeture
│   ├── migration-runner.lib.ts            # [SRV-LIB-007] Exécution des migrations de schéma
│   ├── session-store.lib.ts               # [SRV-LIB-008] Magasin de sessions connect-pg-simple (monté par app.ts)
│   ├── account.repository.ts              # [SRV-LIB-009] Comptes, CGU, rôles, échecs, jetons, sessions du compte
│   ├── profile.repository.ts              # [SRV-LIB-010] Profil, classement, consentement
│   ├── referential.repository.ts          # [SRV-LIB-011] Lecture des référentiels (critères de sécurité, alias)
│   ├── referential-import.repository.ts   # [SRV-LIB-012] Écriture transactionnelle d'un import (critères, alias)
│   ├── weather-cache.repository.ts        # [SRV-LIB-013] Cache daté et historique des pluies
│   ├── source-quota.repository.ts         # [SRV-LIB-014] Compteurs d'appels par source
│   ├── trail-forcing.repository.ts        # [SRV-LIB-015] Forçages d'état et leur journal
│   ├── alert.repository.ts                # [SRV-LIB-016] Alertes et rattachements
│   └── parameter.repository.ts            # [SRV-LIB-017] Paramètres et historique
├── sources/
│   ├── http-json.lib.ts                   # [SRV-LIB-018] Appel HTTP JSON avec délai et erreurs typées
│   ├── open-meteo-forecast.provider.ts    # [SRV-LIB-019] Source Open-Meteo Forecast
│   ├── open-meteo-marine.provider.ts      # [SRV-LIB-020] Source Open-Meteo Marine
│   └── meteo-france-vigilance.provider.ts # [SRV-LIB-021] Source vigilance Météo-France
├── crypto/
│   ├── argon2-hasher.lib.ts               # [SRV-LIB-022] Hachage Argon2id
│   └── random-token.lib.ts                # [SRV-LIB-023] Jeton aléatoire et empreinte SHA-256
├── mail/
│   └── smtp-mailer.lib.ts                 # [SRV-LIB-024] Envoi SMTP (Nodemailer)
├── ai/
│   └── local-ai-client.lib.ts             # [SRV-LIB-025] Client du serveur d'IA local
├── gpx/
│   ├── gpx-xml-writer.lib.ts              # [SRV-LIB-026] Écriture XML GPX (xmlbuilder2)
│   └── gpx-xsd-validator.lib.ts           # [SRV-LIB-027] Validation XSD (xmllint-wasm)
└── scheduler/
    └── interval-scheduler.lib.ts          # [SRV-LIB-028] Tâches périodiques arrêtables
```

### 3.2 Tableau Normalisé des Fichiers du Module

<!-- SIGNATURE-INVENTORY-START -->
| fileId | filepath | file description |
| :--- | :--- | :--- |
| SRV-LIB-001 | server/src/libs/env/env-reader.lib.ts | Seul accès à `process.env` et `process.cwd()` : renvoie les valeurs brutes, non validées, au service de configuration. Implémente la partie environnement du port `SRV-TYP-013`. |
| SRV-LIB-002 | server/src/libs/clock/system-clock.lib.ts | Implémentation système du port `Horloge` ; seul fichier du backend autorisé à appeler `Date.now()` (`ADR-012` point 6). |
| SRV-LIB-003 | server/src/libs/logging/structured-logger.lib.ts | Journaliseur structuré en JSON sur la sortie standard, qui masque les champs sensibles avant écriture. |
| SRV-LIB-004 | server/src/libs/fs/data-file-reader.lib.ts | Lecture des fichiers de données (découpage météo, tables de règles, fichiers d'import, schéma XSD) rendus en `unknown`. |
| SRV-LIB-005 | server/src/libs/fs/report-writer.lib.ts | Écriture des rapports fichier : zones référencées mais absentes au démarrage, compte rendu d'import. |
| SRV-LIB-006 | server/src/libs/db/pg-pool.lib.ts | Création explicite du pool PostgreSQL, exécution de requêtes et de transactions, fermeture à l'arrêt. |
| SRV-LIB-007 | server/src/libs/db/migration-runner.lib.ts | Exécution des migrations de schéma versionnées (outil à choisir, `ADR-002`). |
| SRV-LIB-008 | server/src/libs/db/session-store.lib.ts | Magasin de sessions `connect-pg-simple`, fourni à `express-session` par `app.ts` (sans port). |
| SRV-LIB-009 | server/src/libs/db/account.repository.ts | Dépôt des comptes : création avec la date d'inscription, la date et la version des CGU acceptées et l'attestation d'âge ; rôles ; incrément atomique du compteur d'échecs ; fin de blocage ; remplacement du jeton de réinitialisation d'un compte ; suppression en cascade, avec celle des sessions du compte (requête sur la table des sessions, par l'identifiant rangé dans leur contenu, dans la transaction de suppression, `ADR-004`). |
| SRV-LIB-010 | server/src/libs/db/profile.repository.ts | Dépôt du profil facultatif, du classement des sports favoris et de l'historique du consentement ; suppression des quatre valeurs du profil. |
| SRV-LIB-011 | server/src/libs/db/referential.repository.ts | Lecture des sentiers, jonctions, points d'eau, spots et parcours pilotes (géométries en GeoJSON, version allégée pour l'affichage) ; critères de sécurité des sentiers pilotes (zone, période, statut de validation) lus avec le sentier ; alias de sources lus avec sentiers et spots (`ADR-007`). |
| SRV-LIB-012 | server/src/libs/db/referential-import.repository.ts | Écriture d'un import en une transaction : ajouts, mises à jour, retraits marqués, conservation des forçages et alertes rattachés ; critères de sécurité des sentiers pilotes et alias de sources écrits avec sentiers et spots (`ADR-007`). |
| SRV-LIB-013 | server/src/libs/db/weather-cache.repository.ts | Cache des données externes datées par secteur et par source ; historique horaire des pluies (unicité zone × heure) et purge au-delà d'une date. |
| SRV-LIB-014 | server/src/libs/db/source-quota.repository.ts | Compteur d'appels par source et par jour. |
| SRV-LIB-015 | server/src/libs/db/trail-forcing.repository.ts | Forçages de l'état des sentiers avec auteur, date, motif et échéance. |
| SRV-LIB-016 | server/src/libs/db/alert.repository.ts | Alertes génériques, rattachements aux sentiers et aux spots, retrait. |
| SRV-LIB-017 | server/src/libs/db/parameter.repository.ts | Lecture du jeu de paramètres ; écriture d'une nouvelle valeur avec auteur, date, ancienne valeur et motif (conditionnel, revue A-01). |
| SRV-LIB-018 | server/src/libs/sources/http-json.lib.ts | Appel HTTP JSON par `fetch` avec délai maximal, distinguant erreur de statut, délai dépassé, réponse illisible et refus pour quota. |
| SRV-LIB-019 | server/src/libs/sources/open-meteo-forecast.provider.ts | Source Open-Meteo Forecast : prévisions horaires sur 3 jours d'une zone (pluie, vent, rafales, température, ensoleillement). |
| SRV-LIB-020 | server/src/libs/sources/open-meteo-marine.provider.ts | Source Open-Meteo Marine : houle, vent côtier et hauteur de mer modélisée d'un spot. |
| SRV-LIB-021 | server/src/libs/sources/meteo-france-vigilance.provider.ts | Source vigilance Météo-France (flux Outre-mer), clé d'accès reçue par injection. |
| SRV-LIB-022 | server/src/libs/crypto/argon2-hasher.lib.ts | Hachage et vérification Argon2id hors du fil principal, hachage factice pour un identifiant inconnu. |
| SRV-LIB-023 | server/src/libs/crypto/random-token.lib.ts | Génération d'un jeton aléatoire d'au moins 128 bits et calcul de son empreinte SHA-256. |
| SRV-LIB-024 | server/src/libs/mail/smtp-mailer.lib.ts | Envoi de courriel par SMTP (Nodemailer) vers le serveur configuré (Mailpit en démonstration). |
| SRV-LIB-025 | server/src/libs/ai/local-ai-client.lib.ts | Client HTTP du serveur d'inférence local, avec délai d'attente et abandon de la requête. |
| SRV-LIB-026 | server/src/libs/gpx/gpx-xml-writer.lib.ts | Écriture d'un modèle de document GPX en XML conforme à l'ordre du schéma (xmlbuilder2). |
| SRV-LIB-027 | server/src/libs/gpx/gpx-xsd-validator.lib.ts | Validation d'un document XML contre le schéma XSD GPX 1.1 par xmllint compilé en WebAssembly. |
| SRV-LIB-028 | server/src/libs/scheduler/interval-scheduler.lib.ts | Planification de tâches périodiques, arrêt propre qui attend la fin de la tâche en cours. |
<!-- SIGNATURE-INVENTORY-END -->

---

## 4. Spécifications Extérieures des Contrats & Rôles

- **Sources :** chaque fournisseur valide la réponse brute de l'API par un schéma Zod local au fichier et la convertit dans la forme datée du port `weather-source.types.ts`. Il ne décide ni de la fraîcheur ni du quota : le service de collecte consulte le compteur avant l'appel (`ADR-005` point 5).
- **Tests sans Internet :** les fournisseurs sont testés avec leur vrai code HTTP, `msw` interceptant les requêtes avec des réponses enregistrées (`ADR-011` point 8). Toute requête non prévue fait échouer le test.
- **Masquage des journaux :** `structured-logger.lib.ts` applique `log-redaction.utils.ts` à chaque entrée ; aucun module n'écrit par `console` (`ADR-012` point 5).
- **Sessions :** `session-store.lib.ts` fournit le magasin à `express-session`, monté par `app.ts` ; la suppression des sessions d'un compte est faite par `account.repository.ts` (requête sur la table des sessions), dans la même transaction que la suppression de ses données (`ADR-004`).
- **Hachage factice :** `argon2-hasher.lib.ts` expose une vérification sur un haché factice, utilisée quand l'identifiant est inconnu, pour que le temps de réponse ne révèle pas l'existence du compte (`SPEC-AUTH-04` AC-7).
- **Outil de migration :** `migration-runner.lib.ts` est prévu, mais l'outil (et la façon d'écrire les requêtes) reste à choisir (`ADR-002`, « Conséquences acceptées »).
- **Référentiel et fonds de carte :** la provenance des tracés, des points d'eau et du contour de l'île n'est pas encore choisie (revue de cohérence, point A-08). Les dépôts ci-dessus n'en dépendent pas, mais les fichiers d'import, si.

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`libs/` (global)** | `shared/`, `types/`, `utils/`, modules Node.js, dépendances techniques (`pg`, `express-session`, `connect-pg-simple`, `argon2`, `nodemailer`, `xmlbuilder2`, `xmllint-wasm`, `zod`) | `domain/`, `config/`, `services/`, N4 à N6 | `services/`, racine N6 | `CASE-ARCH-04`, `CASE-ARCH-09`, `CASE-ARCH-10`, `CASE-ARCH-11` |
| **`libs/db/*.repository.ts`** | `libs/db/pg-pool.lib.ts`, `types/` | Les autres dossiers de `libs/` | `services/`, `dependencies.ts`, `index.ts`, `cli/` | `CASE-ARCH-11` |
| **`libs/sources/*.provider.ts`** | `libs/sources/http-json.lib.ts`, `types/`, `zod` | Les autres dossiers de `libs/` | `dependencies.ts` (construction du registre des sources) | `ADR-011` point 8 |
| **`libs/env/`** | Global `process` | Tout autre dossier | Service de configuration (via la racine N6) | `CASE-ARCH-10` |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice de Traçabilité

| ID Fichier | Specs couvertes | ADRs liés | CASEs associés |
| :--- | :--- | :--- | :--- |
| `SRV-LIB-001` | `SPEC-ARCH-03`, `SPEC-ARCH-05` | `ADR-003`, `ADR-012` | `CASE-ARCH-10` |
| `SRV-LIB-002` | `SPEC-ARCH-02` | `ADR-011`, `ADR-012` | `CASE-ARCH-07` |
| `SRV-LIB-003` | `SPEC-AUTH-04`, `REQ-114` | `ADR-004`, `ADR-012` | `CASE-AUTH-25` |
| `SRV-LIB-004` | `SPEC-ARCH-05`, `SPEC-REF-04` | `ADR-003`, `ADR-007`, `ADR-008` | `CASE-ARCH-16..18` |
| `SRV-LIB-005` | `SPEC-METEO-02` AC-5, `SPEC-REF-04` | `ADR-003`, `ADR-007` | `CASE-ARCH-18`, `CASE-METEO-33` |
| `SRV-LIB-006..007` | `SPEC-ARCH-04` | `ADR-002`, `ADR-011` | `CASE-ARCH-14` |
| `SRV-LIB-008` | `SPEC-AUTH-02` | `ADR-004` | `CASE-AUTH-09..14` |
| `SRV-LIB-009` | `SPEC-AUTH-01..04`, `SPEC-AUTH-10`, `SPEC-AUTH-11` | `ADR-002`, `ADR-004` | `CASE-AUTH-01..08`, `CASE-AUTH-15..26`, `CASE-AUTH-45..48` |
| `SRV-LIB-010` | `SPEC-AUTH-05..07`, `SPEC-AUTH-09` | `ADR-002`, `ADR-004` | `CASE-AUTH-27..38`, `CASE-AUTH-41..44` |
| `SRV-LIB-011` | `SPEC-REF-01..03`, `SPEC-REF-05`, `SPEC-TRAIL-08` | `ADR-002`, `ADR-006`, `ADR-007` | `CASE-REF-01..13`, `CASE-REF-29..30` |
| `SRV-LIB-012` | `SPEC-REF-04` | `ADR-002`, `ADR-007` | `CASE-REF-14..24` |
| `SRV-LIB-013` | `SPEC-METEO-01`, `SPEC-METEO-05` | `ADR-002`, `ADR-005` | `CASE-METEO-19..24` |
| `SRV-LIB-014` | `SPEC-METEO-01`, `SPEC-ARCH-11` | `ADR-005` | `CASE-ARCH-19`, `CASE-ARCH-37` |
| `SRV-LIB-015` | `SPEC-ADMIN-02`, `R-08` | `ADR-002` | `CASE-ADMIN-02` |
| `SRV-LIB-016` | `SPEC-ADMIN-03`, `SPEC-ADMIN-04` | `ADR-002` | `CASE-ADMIN-03`, `CASE-ADMIN-04` |
| `SRV-LIB-017` | `SPEC-ARCH-05` | `ADR-003` | `CASE-ARCH-16` |
| `SRV-LIB-018..021` | `SPEC-METEO-01`, `REQ-103`, `REQ-113` | `ADR-005`, `ADR-011` | `CASE-METEO-01..06`, `CASE-METEO-25..31` |
| `SRV-LIB-022..023` | `SPEC-AUTH-03`, `SPEC-AUTH-04`, `REQ-114` | `ADR-004` | `CASE-AUTH-15..26` |
| `SRV-LIB-024` | `SPEC-AUTH-03`, `SPEC-ARCH-11` | `ADR-004` | `CASE-AUTH-15..19` |
| `SRV-LIB-025` | `SPEC-CALC-07` | `ADR-009` | `CASE-CALC-28..32` |
| `SRV-LIB-026..027` | `SPEC-GPX-02`, `SPEC-GPX-03`, `REQ-110` | `ADR-010`, `ADR-011` | `CASE-GPX-16..20` |
| `SRV-LIB-028` | `SPEC-METEO-01` AC-5 | `ADR-005` | `CASE-METEO-01..06` |

### 6.2 Sceau Formel d'Attestation

Ce document fixe l'inventaire cible des connecteurs du backend : 28 fichiers (`SRV-LIB-001..028`). Le code n'existe pas encore. Le monopole des I/O (`CASE-ARCH-09`), de l'environnement (`CASE-ARCH-10`) et la cécité métier (`CASE-ARCH-11`) seront vérifiés dès la création des fichiers.

*Document proposé pour les connecteurs du backend (`server/src/libs/`), en attente de validation collégiale.*
