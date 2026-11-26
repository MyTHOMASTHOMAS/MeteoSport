# Spécifications — Architecture, application web orientée mobile, paramétrage et intégrité modulaire

**Domaine :** `ARCH`  
**Document maître :** `tdd/specs/sommaire.md`  
**Sources CDC (ownership) :** `tdd/docs/cdc/cahier-des-charges-v1.md` (v1.3 du 24/11/2026) — `REQ-101`, `REQ-102`, `REQ-108`, `REQ-109`, `REQ-111`, `REQ-115` ; contraintes 2, 3, 5, 6, 8 ; C4 partiel avec `REF`  
**Renvois techniques (pas ownership — norme = sommaire) :** appui mise en œuvre / ADR vers `REQ-103`/`REQ-104` (`METEO`), `REQ-105`/`REQ-114`/`R-16` (`AUTH`), `REQ-106` (`ADMIN`), `REQ-107`/`R-05`/`R-19`/`R-20` (`CALC`), `R-03`/`R-07` (`METEO`), `R-12` (`COMP`), `R-17` (`AUTH`/`CALC`).  
**Note terminologique :** le CDC n'emploie pas « PWA » (`REQ-101` / contrainte 5) ; libellé = « application web orientée mobile » / « installation sur l'écran d'accueil ». « PWA » ci-dessous n'apparaît que comme précision technique d'équipe ≠ CDC.  
**ADR d'ancrage :** [`ADR-001`](../docs/adr/ADR-001.md) *(et `ADR-002` à `ADR-011` à mesure de leur rédaction)*  
**Signatures de référence :** `tdd/docs/signature/` *(à rédiger et valider collégialement les 25–26/11/2026)*

### Périmètre d'application

Le domaine `ARCH` couvre deux volets complémentaires :

1. **L'intégrité structurelle et la qualité du code applicatif** du monorepo (`shared/src/`, `web/src/`, `server/src/`), régies par un Double DAG strict, l'isolation des calculs purs et des effets de bord, ainsi que des règles mesurables vérifiées automatiquement (choix d'équipe / ADR — distincts de l'ownership CDC).
2. **Les exigences système transverses du CDC** : externalisation et validation du paramétrage, ergonomie mobile-first, application web orientée mobile connectée, écran hors connexion et purge locale des données personnelles.

Les audits statiques d'architecture régissent exclusivement les répertoires sources applicatifs (`shared/src/`, `web/src/`, `server/src/`). Ils n'imposent aucune contrainte syntaxique intrusive sur le dossier `tests/` (y compris `tests/helpers/` et les fichiers de tests unitaires et d'intégration).

---

## SPEC-ARCH-01 — Double DAG monorepo et étanchéité des couches (`shared`, `web`, `server`)

**Exigence (ownership) :** `REQ-102`, `REQ-108`, `REQ-115` *(et choix d'équipe / `ADR-001`)*  
**Appui technique / renvois :** `REQ-105`, `REQ-106`, `REQ-107` (avec règles `R-05`, `R-16`)  
**Statut :** proposé  
**Version :** v1 (25/11/2026)

### Règle

> Le dépôt est structuré en monorepo composé de trois workspaces strictement isolés : `shared`, `web` (React 19) et `server` (Express 5).
> L'architecture des dépendances obéit à un **Double DAG** unilatéral, sans aucun cycle direct ou indirect :
> 1. **Étage 1 (Macro-DAG monorepo) :** `web` et `server` peuvent importer depuis `shared`. `shared` n'importe rien de `web` ni de `server`. `web` et `server` ne s'importent jamais mutuellement.
> 2. **Étage 2 (Micro-DAG interne de chaque workspace) :** chaque workspace applique un ordre topologique strict par dossier. Dans `shared`, les schémas Zod constituent la source unique de vérité dont découlent les types puis les utilitaires communs. Dans `web`, la hiérarchie sépare strictement fondations pures, connecteurs navigateur (`libs/`, incluant la lecture brute de `import.meta.env`) et déclarations statiques + schémas Zod (`config/`, zéro I/O) en parallèle, services front (`services/`, réunifiant `libs/` et `config/` dont la validation d'env au démarrage), appels API, stores, hooks sans JSX, composants unitaires, composants construits métier, layouts, pages autonomes et Composition Root. Dans `server`, les moteurs métier purs (`domain/`), les connecteurs techniques I/O aveugles (`libs/`, incluant la récupération brute de l'environnement et des fichiers) et les déclarations statiques + schémas de validation (`config/`, zéro I/O) sont strictement isolés en parallèle, `services/` réunifie et orchestre l'ensemble (y compris l'interprétation au démarrage des schémas de `config/` sur les données récupérées par `libs/`), et `controllers/` / `middlewares/` exposent les endpoints exclusivement via `services/`.

#### 1. Étage 1 — Macro-DAG Monorepo

```text
                   +------------------------------+
                   |         shared/src/          |
                   |  (Isomorphe - zero I/O,      |
                   |   source de verite Zod)      |
                   +------+----------------+------+
                          |                |
                          v                v
         +--------------------+        +--------------------+
         |     web/src/       |   X    |    server/src/     |
         | (Instance Front    |<------>|  (Instance Back    |
         |  React 19 compile) |INTERDIT|  Express 5 / Node) |
         +--------------------+        +--------------------+
```

**Ordre topologique macro :** $\text{shared} \prec (\text{web} \parallel \text{server})$

#### 2. Étage 2A — Micro-DAG `shared/src/`

```text
  +--------------+
  |  constants/  |  N0 : Primitives & enumerations metier figees (verdicts, sports, roles)
  +------+-------+
         v
  +--------------+
  |   schemas/   |  N1 : Schemas Zod (source unique de verite des contrats & validations)
  +------+-------+
         v
  +--------------+
  |    types/    |  N2 : Types TypeScript derives directement des schemas (z.infer)
  +------+-------+
         v
  +--------------+
  |    utils/    |  N3 : Fonctions pures isomorphes communes (dates, formats, arrondis)
  +--------------+
```

**Ordre topologique `shared/src/` :** $\text{constants} \prec \text{schemas} \prec \text{types} \prec \text{utils}$

| Niveau | Dossier (`shared/src/`) | Peut importer (interne) | Interdictions absolues |
| :--- | :--- | :--- | :--- |
| **0** | `constants/` | *(aucun)* | `schemas/`, `types/`, `utils/`, tout module Node.js ou API DOM/navigateur |
| **1** | `schemas/` | `constants/` | `types/`, `utils/`, logique d'exécution hors schémas Zod |
| **2** | `types/` | `constants/`, `schemas/` *(exclusivement via `import type` pour `z.infer<typeof ...>`)* | `utils/`, tout `import` de valeur (non-`type`), code exécutable runtime |
| **3** | `utils/` | `constants/`, `schemas/`, `types/` | Tout état global mutable, tout appel I/O (`fs`, `fetch`, `window`, `localStorage`) |

#### 3. Étage 2B — Micro-DAG `web/src/` (React 19)

```text
  +--------------+     +--------------+
  |  constants/  |     |    types/    |  N0 : Constantes UI, routes, libelles FR & types locaux (zero JSX)
  +------+-------+     +------+-------+
         +----------+---------+
                    v
           +----------------+
           |     utils/     |            N1 : Fonctions pures reservees au front (zero JSX, zero I/O)
           +--------+-------+
                    |
     +--------------+--------------+
     v                             v
+----------+                 +----------+
|   libs/  |        X        |  config/ | N2 : Connecteurs navigateur (HTTP, import.meta.env,
| (Brut/IO)|<--------------->|(Statiques|      carte, stockage/purge locale, Blob, reseau) ||
+----+-----+    INTERDIT     | & Zod)   |      Declarations statiques & schemas Zod env (zero I/O, zero JSX)
     |                       +-----+----+
     +--------------+--------------+
                    v
           +----------------+
           |   services/    |            N3 : Reunification & services front (validation env au
           +--------+-------+                 demarrage sur libs + config - zero JSX)
                    |
     +--------------+--------------+
     v                             v
+----------+                 +----------+
|   api/   |                 |  stores/ | N4 : Appels endpoints types (Zod) || Etat global client (zero JSX)
+----+-----+                 +----+-----+
     +--------------+-------------+
                    v
           +----------------+
           |     hooks/     |            N5 : Custom hooks React (use* - logique reactive, zero JSX)
           +--------+-------+
                    v
         +--------------------+
         |  components/ui/    |          N6 : Composants unitaires atomiques sans logique metier
         +----------+---------+               (Button, Input, Badge, Card, Modal, AlertBanner)
                    v
       +------------------------+
       |  components/features/  |        N7 : Composants construits metier (TrailMap, VerdictCard,
       +------------+-----------+             WeatherTimeline, FishingSpotCard, AdminAlertForm)
                    v
           +----------------+
           |    layouts/    |            N8 : Gabarits mobile-first & gardes visuels (Auth, Admin, Offline)
           +--------+-------+
                    v
           +----------------+
           |     pages/     |            N9 : Ecrans de routes autonomes (zero import croise entre pages)
           +--------+-------+
                    v
           +----------------+
           |      app/      |            N10 : Composition Root front (App.tsx, router.tsx,
           +----------------+                  main.tsx, sw.ts / service-worker.ts)
```

**Ordre topologique `web/src/` :** $(\text{constants} \parallel \text{types}) \prec \text{utils} \prec (\text{libs} \parallel \text{config}) \prec \text{services} \prec (\text{api} \parallel \text{stores}) \prec \text{hooks} \prec \text{components/ui} \prec \text{components/features} \prec \text{layouts} \prec \text{pages} \prec \text{app}$

| Niveau | Dossier (`web/src/`) | Peut importer (`web/src/` + `shared/`) | Interdictions absolues |
| :--- | :--- | :--- | :--- |
| **0** | `constants/`, `types/` | `shared/` | Tout autre dossier `web/src/`, JSX, I/O |
| **1** | `utils/` | `shared/`, N0 | N2 à N10, JSX, I/O |
| **2** | `libs/` | `shared/`, N0–N1 | `config/`, N3 à N10, JSX, logique métier |
| **2** | `config/` | `shared/`, N0–N1 | `libs/`, N3 à N10, JSX, tout I/O ou `import.meta.env` |
| **3** | `services/` | `shared/`, N0–N2 (`libs/`, `config/`) | N4 à N10, JSX |
| **4** | `api/`, `stores/` | `shared/`, N0–N3 | N5 à N10, JSX ; aucun cycle `api/` $\leftrightarrow$ `stores/` |
| **5** | `hooks/` | `shared/`, N0–N4, `hooks/` *(frères)* | N6 à N10, tout JSX/VDOM |
| **6** | `components/ui/` | `shared/` *(const/types)*, N0–N1, `components/ui/` *(frères)* *(hooks natifs React `useState`/`useEffect`/`useRef`/`useId` autorisés)* | `libs/`, `config/`, `services/`, `api/`, `stores/`, `hooks/` (`N5`), N7 à N10 |
| **7** | `components/features/` | `shared/`, N0–N6, `components/features/` *(frères sans cycle)* | N8 à N10 |
| **8** | `layouts/` | `shared/`, N0–N7 | N9 à N10 |
| **9** | `pages/` | `shared/`, N0–N8 | Autres pages dans `pages/`, `app/` |
| **10** | `app/` | `shared/`, N0–N9 | *(Point terminal — ne doit être importé par aucun autre dossier)* |

#### 4. Étage 2C — Micro-DAG `server/src/` (Express 5)

```text
                     +----------------+
                     |     types/     |  N0 : Interfaces/ports serveur (Providers, Repositories, AppConfig)
                     +--------+-------+
                              v
                     +----------------+
                     |     utils/     |  N1 : Fonctions pures reservees au serveur (zero I/O)
                     +--------+-------+
                              |
       +----------------------+----------------------+
       v                      v                      v
+--------------+      +--------------+      +----------------+
|   domain/    |      |    libs/     |      |    config/     |  N2 : Moteurs metier purs (zero I/O) ||
| (Metier pur, |  X   | (Connecteurs |  X   | (Const statiques|       Connecteurs I/O aveugles (BDD,
|  zero I/O)   |<---->| I/O aveugles)|<---->|  & schemas Zod |       HTTP, env/fs, SMTP, Argon2, IA)
+------+-------+      +------+-------+      |  env/config)   |       || Declarations statiques &
       |                     |              +--------+-------+       schemas Zod de validation (zero I/O)
       |                     |                       |
       +---------------------+-----------------------+
                             v
                    +----------------+
                    |   services/    |  N3 : Reunification & orchestration (domain + libs + config,
                    +--------+-------+       dont validation/chargement env & config au demarrage)
                             |
              +--------------+--------------+
              v                             v
       +--------------+            +----------------+
       | controllers/ |            |  middlewares/  |  N4 : Handlers HTTP Express || Gardes Auth/RBAC/Err,
       | (Endpoints)  |            | (Auth/RBAC/Err)|       validation Zod, erreurs normalisees
       +------+-------+            +--------+-------+
              +--------------+--------------+
                             v
                    +----------------+
                    |    routes/     |  N5 : Arborescence des routeurs Express 5
                    +--------+-------+
                             v
                    +----------------+
                    |    index.ts    |  N6 : Composition Root serveur (demarrage, injection & SIGINT/SIGTERM)
                    +----------------+
```

**Ordre topologique `server/src/` :** $\text{types} \prec \text{utils} \prec (\text{domain} \parallel \text{libs} \parallel \text{config}) \prec \text{services} \prec (\text{controllers} \parallel \text{middlewares}) \prec \text{routes} \prec \text{index.ts}$

| Niveau | Dossier (`server/src/`) | Peut importer (`server/src/` + `shared/`) | Interdictions absolues |
| :--- | :--- | :--- | :--- |
| **0** | `types/` | `shared/` | Tout autre dossier `server/src/`, code exécutable runtime |
| **1** | `utils/` | `shared/`, `types/` | N2 à N6, tout I/O |
| **2** | `domain/` | `shared/`, `types/`, `utils/` | `libs/`, `config/`, N3 à N6, tout module I/O Node.js ou `process.env` |
| **2** | `libs/` | `shared/`, `types/`, `utils/` | `domain/`, `config/`, N3 à N6 |
| **2** | `config/` | `shared/`, `types/`, `utils/` | `domain/`, `libs/`, N3 à N6, tout module I/O Node.js ou `process.env` |
| **3** | `services/` | `shared/`, N0–N2 (`domain/`, `libs/`, `config/`) | N4 à N6 |
| **4** | `controllers/`, `middlewares/` | `shared/`, `types/`, `utils/`, `services/` | `domain/`, `libs/`, `config/`, `routes/`, `index.ts` |
| **5** | `routes/` | `shared/`, `types/`, `controllers/`, `middlewares/` | `domain/`, `libs/`, `config/`, `services/`, `index.ts` |
| **6** | `index.ts` | `shared/`, N0–N5 | *(Point terminal — ne doit être importé par aucun autre fichier)* |

### Portée

- Couvre l'isolation stricte entre les trois workspaces du monorepo (`shared`, `web`, `server`).
- Couvre l'absence absolue de dépendances circulaires au sein de chaque workspace et entre workspaces.
- Couvre la pureté déclarative des couches `types/` (`shared/src/types/`, `web/src/types/`, `server/src/types/`).
- Couvre la hiérarchie interne de `shared/src/`, `web/src/` et `server/src/` selon les matrices d'admissibilité ci-dessus.
- Couvre l'étanchéité de `shared/src/` et `web/src/` vis-à-vis des modules natifs Node.js.
- Ne couvre pas la pureté interne détaillée des moteurs métier → `SPEC-ARCH-02`.
- Ne couvre pas le monopole des I/O dans `libs/` → `SPEC-ARCH-03`.
- Ne couvre pas les règles de volumétrie, de typage et de complexité → `SPEC-ARCH-07` à `SPEC-ARCH-09`.

### Scénarios nominaux

```gherkin
Scénario : Étanchéité macro du monorepo (Étage 1)
  Étant donné l'ensemble des fichiers sources des workspaces "shared", "web" et "server"
  Quand on analyse tous les imports inter-workspaces
  Alors "web" et "server" n'importent que depuis "shared"
  Et "shared" n'importe aucun module de "web" ni de "server"
  Et aucun fichier de "web" n'importe depuis "server" ni inversement

Scénario : Respect du Micro-DAG de shared (Étage 2A)
  Étant donné les fichiers situés sous "shared/src/"
  Quand on analyse les imports internes et externes
  Alors l'ordre topologique "constants -> schemas -> types -> utils" est strictement respecté
  Et aucun module natif Node.js ni aucune API DOM/navigateur n'est importé dans "shared/src/"

Scénario : Respect du Micro-DAG React 19 de web (Étage 2B)
  Étant donné les fichiers TypeScript et TSX situés sous "web/src/"
  Quand on analyse les imports internes
  Alors l'ordre topologique N0 à N10 est strictement respecté
  Et "libs/" et "config/" n'ont aucun import mutuel
  Et seul "services/" (et "app/") réunit "libs/" et "config/"
  Et aucun composant unitaire de "components/ui/" n'importe "hooks/", de composant métier, d'API ou de page
  Et aucun fichier des couches N0 à N5 (y compris "services/", "hooks/" et "libs/") ne contient ou n'importe de JSX
  Et aucune page de "pages/" n'importe une autre page

Scénario : Respect du Micro-DAG Express 5 de server (Étage 2C)
  Étant donné les fichiers situés sous "server/src/"
  Quand on analyse les imports internes
  Alors l'ordre topologique N0 à N6 est strictement respecté
  Et "domain/", "libs/" et "config/" n'ont aucun import mutuel
  Et seul "services/" (et "index.ts") réunit "domain/", "libs/" et "config/"
  Et "controllers/" et "middlewares/" n'importent ni "domain/", ni "libs/", ni "config/"
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | `server/src/libs/` importe `server/src/config/`, ou `server/src/config/` importe `server/src/libs/` (`fs`/`env`) | Rejeté : `libs/` (I/O pur) et `config/` (constantes statiques & schémas Zod purs) sont isolés en parallèle en N2 ; seul `services/` les réunit pour lire et valider la configuration. |
| 2 | `web/src/components/ui/modal.tsx` importe un hook de `hooks/` ou un composant de `components/features/` | Rejeté : `components/ui/` n'importe jamais `hooks/` (`N5`). Les comportements UI locaux utilisent directement les hooks natifs React (`useState`, `useEffect`, `useRef`, `useId`) dans le composant `.tsx` ; toute logique complexe ou pilotée par l'état (authentification, alertes) réside dans `components/features/` (`N7`), qui peut importer `hooks/`. |
| 3 | `web/src/pages/trail-page.tsx` importe `web/src/pages/comparator-page.tsx` | Rejeté : les pages sont autonomes ; tout composant partagé descend dans `components/features/` ou `components/ui/`. |
| 4 | `shared/src/schemas/` importe une fonction depuis `shared/src/utils/` | Rejeté : viole `constants -> schemas -> types -> utils`. |
| 5 | `server/src/controllers/` appelle directement un moteur de `server/src/domain/` | Rejeté : tout flux HTTP transite obligatoirement par `server/src/services/`. |
| 6 | Dépendance circulaire indirecte au sein d'une même couche (ex. `trail.service.ts` et `meteo.service.ts`) | Rejetée : le graphe intra-couche doit également rester strictement acyclique. |
| 7 | Déclaration de classe instanciable, de `const enum` ou de fonction exécutable dans `*/src/types/` | Rejetée : la couche `types/` n'accepte que `interface` et `type` (incluant `z.infer`), afin d'être intégralement effacée à la compilation (`verbatimModuleSyntax: true`) et compatible avec la transpilation isolée (Vite/`esbuild`). Les énumérations de valeurs résident dans `constants/` (`as const`). |
| 8 | `shared/src/types/` utilise un `import` de valeur (non-`type`) depuis `schemas/` ou `zod` pour `z.infer<typeof ...>` | Rejeté : tout import dans `*/src/types/` doit être exclusivement `import type` afin d'être effacé à la compilation sans chargement ni exécution runtime. |

### Ce qui n'est pas défini

- *25/11/2026* — Gestionnaire de workspaces monorepo (npm workspaces vs pnpm workspaces) : à finaliser dans `ADR-001` à l'initialisation du dépôt.
- *25/11/2026* — Outil d'exécution des contrôles statiques du Double DAG : à préciser dans `ADR-011`.

### Critères d'acceptation

- [ ] `AC-ARCH-01-1` — Le graphe global de dépendances du monorepo est strictement acyclique et respecte l'isolation $\text{shared} \prec (\text{web} \parallel \text{server})$ (`CASE-ARCH-01-1`).
- [ ] `AC-ARCH-01-2` — `shared/src/` respecte strictement $\text{constants} \prec \text{schemas} \prec \text{types} \prec \text{utils}$, sans aucun import Node.js ni navigateur (`CASE-ARCH-01-2`).
- [ ] `AC-ARCH-01-3` — `web/src/` respecte la matrice d'admissibilité N0 à N10 sans dépendance ascendante, avec isolation mutuelle `libs/` vs `config/` et réunification via `services/`, sans JSX dans N0–N5 et sans import croisé entre `pages/` (`CASE-ARCH-01-3`).
- [ ] `AC-ARCH-01-4` — `server/src/` respecte la matrice d'admissibilité N0 à N6 : isolation mutuelle entre `domain/`, `libs/` et `config/`, réunification exclusivement via `services/` (et `index.ts`), et étanchéité de `controllers/` et `middlewares/` vis-à-vis de `domain/`, `libs/` et `config/` (`CASE-ARCH-01-4`).
- [ ] `AC-ARCH-01-5` — Les dossiers `types/` de chaque workspace ne contiennent aucune instruction exécutable runtime et n'utilisent exclusivement que des déclarations `import type` (notamment depuis `schemas/` pour `z.infer<typeof ...>`), garanties par `verbatimModuleSyntax: true` et l'audit AST (`CASE-ARCH-01-5`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Ajout de `constants/` en N0 dans `shared/src/` | Acceptée | Permet aux schémas Zod (`z.enum`) et aux deux apps de partager les valeurs métier figées sans casser `schemas -> types -> utils`. |
| Ajout de `domain/` dans `server/src/` (parallèle à `libs/`) | Acceptée | Garantit techniquement `REQ-107` et `R-05` (calculs déterministes purs sans I/O ni IA). |
| Isoler `config/` (constantes statiques & schémas Zod purs) en parallèle de `libs/` et réunifier dans `services/` | Acceptée | Garde `config/` pure (zéro I/O) et confie à un service de démarrage la récupération brute (`libs/`) + validation contre les schémas (`config/`). |

---

## SPEC-ARCH-02 — Pureté, zéro-I/O et déterminisme de `server/src/domain/` et `shared/src/`

**Exigence (ownership) :** Choix d'architecture équipe (`ADR-008`)  
**Appui technique / renvois :** `REQ-107` (avec règles `R-05`, `R-12`, `R-19`, `R-20` ; `SPEC-CALC-08`, `ADR-008`)  
**Statut :** proposé  
**Version :** v1 (25/11/2026)

### Règle

> Les modules de `server/src/domain/` portent l'intégralité des moteurs métier déterministes de MeteoSport : calculs physiologiques et de sécurité (`CALC`), routage sur graphe et trajet conseillé (`TRAIL`), évaluation des spots (`PECHE`), score comparatif et départage (`COMP`), sérialisation et simplification de trace (`GPX`).
> Ces modules, ainsi que `shared/src/utils/`, sont strictement exempts d'I/O, d'appels IA, d'accès à l'environnement (`process.env`), à l'horloge système implicite (`Date.now()`, `new Date()` sans argument) ou à l'aléatoire (`Math.random()`).
> À entrées et paramètres identiques, ils retournent toujours un résultat strictement identique, sans état global partagé ni mutation des structures passées en entrée.

### Portée

- Couvre l'absence absolue d'imports système Node.js (`fs`, `fs/promises`, `http`, `https`, `net`, `dgram`, `tls`, `dns`, `stream`, `zlib`, `child_process`, `worker_threads`, `crypto`, `os`, `path`, `url`, `vm`, `module`, `process`, avec ou sans préfixe `node:` ni sous-chemin) et de clients réseau (`fetch`) dans `server/src/domain/` et `shared/src/`.
- Couvre l'interdiction de tout appel à une IA dans `server/src/domain/` (`R-05`).
- Couvre l'injection explicite des données temporelles (date/heure courante ou de départ) et des paramètres configurables en entrée des fonctions de `domain/`.
- Couvre la reproductibilité stricte sur jeux de données de référence (`REQ-107`, `SPEC-CALC-08`).
- Ne couvre pas la rédaction optionnelle d'explications par IA gratuite → `SPEC-CALC-07` / `ADR-009` (cantonnée à `libs/` + `services/`).
- Ne couvre pas les formules métier détaillées → domaines `CALC`, `TRAIL`, `PECHE`, `COMP`, `GPX`.

### Scénarios nominaux

```gherkin
Scénario : Absence totale d'I/O et de non-déterminisme dans server/src/domain/
  Étant donné l'ensemble des fichiers situés sous "server/src/domain/"
  Quand on analyse leurs imports et appels
  Alors aucun module système Node.js d'I/O ni "fetch" n'est importé ou appelé
  Et aucun appel direct à "process.env", "Date.now()", "new Date()" sans argument ou "Math.random()" n'apparaît
  Et aucun connecteur IA n'est importé

Scénario : Reproductibilité absolue des moteurs métier
  Étant donné des entrées fixées (profil, itinéraire, météo, paramètres et horodatage explicite)
  Quand les fonctions de "server/src/domain/" sont exécutées plusieurs fois à des instants différents
  Alors elles produisent exactement les mêmes résultats sans muter les objets d'entrée
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Utilisation de `new Date()` sans argument dans un calcul de fraîcheur ou de créneau au sein de `domain/` | Rejetée : l'instant courant `now` doit être passé en paramètre depuis `services/` pour garantir le déterminisme. |
| 2 | Lecture d'une constante de seuil depuis `process.env` dans `domain/` | Rejetée : les seuils et paramètres (`REQ-115`) sont passés en entrée par `services/` depuis `config/`. |
| 3 | Cache mémoire mutable (variable globale `Map`) partagé entre deux appels dans `domain/` | Rejetée : tout cache réside dans `libs/` ou `services/`, jamais dans `domain/`. |

### Ce qui n'est pas défini

- *25/11/2026* — Répartition interne des sous-dossiers de `server/src/domain/` (`calc/`, `trail/`, `peche/`, `comp/`, `gpx/`, `meteo/`) : à sceller dans les signatures (`tdd/docs/signature/`).

### Critères d'acceptation

- [ ] `AC-ARCH-02-1` — Aucun fichier de `server/src/domain/` ni de `shared/src/` n'importe de module système Node.js d'I/O (`fs`, `fs/promises`, `child_process`, `worker_threads`, `net`, `dgram`, `tls`, `dns`, `http`, `https`, `stream`, `zlib`, `crypto`, `os`, `path`, `url`, `vm`, `module`, `process`, avec ou sans préfixe `node:`) ni n'accède à `process.env`, `process.cwd()` ou `fetch` (`CASE-ARCH-02-1`).
- [ ] `AC-ARCH-02-2` — Aucun fichier de `server/src/domain/` n'invoque `Math.random()`, `Date.now()` ou `new Date()` sans argument, ni aucun client IA (`CASE-ARCH-02-2`).
- [ ] `AC-ARCH-02-3` — Les fonctions de `server/src/domain/` sont testables de manière unitaire et synchrone sans base de données ni serveur HTTP, et retournent des résultats identiques à entrées et paramètres identiques (`CASE-ARCH-02-3`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Étendre la contrainte d'horloge explicite (`now` en paramètre) à `domain/` | Acceptée | Indispensable pour tester déterministement la fraîcheur (`SPEC-METEO-06`), les créneaux du jour même (`R-18`) et l'expiration des forçages/alertes. |

---

## SPEC-ARCH-03 — Isolation des effets de bord et connecteurs techniques aveugles (`libs/`)

**Exigence (ownership) :** `REQ-102`, `REQ-108`, `REQ-115` *(et choix d'architecture équipe)*  
**Appui technique / renvois :** `REQ-103`, `REQ-104`, `REQ-114` (avec règle `R-07` ; `ADR-002` à `ADR-006`, `ADR-009`, `ADR-010`)  
**Statut :** proposé  
**Version :** v1.1 (26/11/2026)

### Règle

> Toute interaction avec le monde extérieur est strictement confinée aux couches `libs/` :
> - Côté serveur (`server/src/libs/`), elle détient le monopole absolu des accès au système de fichiers (`fs`, `fs/promises`), aux variables d'environnement (`process.env`), au répertoire courant (`process.cwd()`), à la base de données, aux API externes météo/marines/sentiers, au serveur SMTP local, au client IA gratuit optionnel, aux opérations cryptographiques de hachage et à la validation XSD GPX.
> - Côté client (`web/src/libs/`), elle détient le monopole des appels HTTP bruts (`fetch`), de la lecture brute de l'environnement Vite (`import.meta.env`), du stockage navigateur (`localStorage`, `sessionStorage`, `indexedDB`, `document.cookie`, Cache API `caches`), du téléchargement de fichiers `.gpx` (`Blob`), de la détection réseau (`navigator.onLine`) et de l'encapsulation de la bibliothèque cartographique. **Exception explicite :** le point d'entrée du Service Worker (`web/src/app/sw.ts` / `web/src/app/service-worker.ts`, exécuté dans le contexte isolé `ServiceWorkerGlobalScope`) est autorisé à utiliser directement `fetch` et `caches` uniquement pour l'installabilité et la page hors connexion de `SPEC-ARCH-06`, sans mise en cache de données personnelles ni de réponses `/api/*`.
> Les modules de `libs/` sont **aveugles au domaine métier** : ils n'importent jamais `domain/` ni `config/` et reçoivent leurs réglages techniques par injection.

### Portée

- Couvre le confinement exclusif des imports natifs Node.js d'I/O et système (`fs`, `fs/promises`, `path`, `http`, `https`, `net`, `dgram`, `tls`, `dns`, `stream`, `zlib`, `os`, `child_process`, `worker_threads`, `crypto`, `vm`, `module`, `process`, avec ou sans préfixe `node:` ni sous-chemin) à `server/src/libs/` ; `server/src/index.ts` n'importe aucun de ces modules et peut enregistrer les handlers de signaux OS (`SIGINT`/`SIGTERM`) via l'API globale `process.on`.
- Couvre le monopole absolu de `process.env` et `process.cwd()` dans un connecteur dédié sous `server/src/libs/` (ex. `server/src/libs/env/`), et de `import.meta.env` dans un connecteur dédié sous `web/src/libs/` (ex. `web/src/libs/env/`), qui fournissent chacun les valeurs brutes au service de validation de configuration de leur workspace (`services/`).
- Couvre le confinement des APIs navigateur d'effet de bord (`fetch`, `import.meta.env`, `localStorage`, `sessionStorage`, `indexedDB`, `document.cookie`, `caches`, `Blob`, `navigator.onLine`) dans `web/src/libs/`, à l'exception explicite de `fetch` et `caches` dans `web/src/app/sw.ts` / `web/src/app/service-worker.ts`.
- Couvre la cécité métier de `libs/` (aucune règle métier trail, pêche, verdict ou RGPD dans `libs/`).
- Ne couvre pas l'assemblage des dépendances et signaux OS `SIGINT`/`SIGTERM` dans `server/src/index.ts` → `SPEC-ARCH-04`.
- Ne couvre pas la stratégie de cache métier et les quotas des sources → `ADR-005` / domaine `METEO`.

### Scénarios nominaux

```gherkin
Scénario : Monopole des I/O serveur, de process.env et de process.cwd() dans server/src/libs/
  Étant donné l'arborescence complète de "server/src/"
  Quand on recherche les imports de modules I/O ou système Node.js et les accès directs à "process.env" ou "process.cwd()"
  Alors aucun n'apparaît dans "types/", "utils/", "domain/", "config/", "services/", "controllers/", "middlewares/" ou "routes/"
  Et "server/src/index.ts" n'importe aucun module système Node.js (les signaux "SIGINT"/"SIGTERM" utilisent le global "process.on")
  Et les accès directs à "process.env" et "process.cwd()" sont cantonnés au connecteur dédié de "server/src/libs/" utilisé par le service de validation de "server/src/services/"

Scénario : Monopole des effets de bord navigateur dans web/src/libs/
  Étant donné l'arborescence complète de "web/src/"
  Quand on recherche les accès directs à "fetch", "import.meta.env", "localStorage", "sessionStorage", "indexedDB", "document.cookie", "caches", "Blob" et "navigator.onLine"
  Alors ils sont cantonnés exclusivement à "web/src/libs/" (à l'exception explicite de "fetch" et "caches" dans "web/src/app/sw.ts" / "web/src/app/service-worker.ts")
  Et aucun composant React, hook ni service n'accède directement au stockage navigateur, à "import.meta.env" ou à "fetch"

Scénario : Cécité métier des couches libs/
  Étant donné les fichiers situés dans "server/src/libs/" et "web/src/libs/"
  Quand on inspecte leurs imports
  Alors "server/src/libs/" n'importe ni "server/src/domain/" ni "server/src/config/"
  Et "web/src/libs/" n'importe jamais "web/src/config/"
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Import nu sans préfixe `node:` (ex. `import fs from 'fs'`) ou sous-chemin (ex. `import fs from 'node:fs/promises'`) dans `server/src/services/` | Rejeté : équivalence stricte `node:X`, `X` et `X/*`, confinement absolu dans `server/src/libs/`. |
| 2 | Appel direct à `localStorage.setItem` ou `import.meta.env` dans un composant React, un hook ou `web/src/config/` | Rejeté : doit passer par le connecteur dédié de `web/src/libs/` (et par `web/src/services/` pour la validation d'env). |
| 3 | Accès direct à `process.env` ou `process.cwd()` dans `server/src/index.ts`, `config/` ou un service | Rejeté : la récupération brute passe par `server/src/libs/env/`, la déclaration/validation Zod par `server/src/config/` et la réunification par le service dédié de `server/src/services/`. |
| 4 | Utilisation de `fetch` et `caches` dans `web/src/app/sw.ts` (ou `service-worker.ts`) | Autorisée : contexte isolé `ServiceWorkerGlobalScope` pour l'écran hors connexion et l'installation (`SPEC-ARCH-06`), sans mise en cache de données personnelles ni `/api/*`. |

### Ce qui n'est pas défini

- *25/11/2026* — Bibliothèques concrètes encapsulées dans `libs/` (pilote SQL/PostGIS ou SQLite, Argon2/bcrypt, client carte Leaflet/MapLibre, validateur XSD) : tranchées dans `ADR-002`, `ADR-004`, `ADR-006` et `ADR-010`.

### Critères d'acceptation

- [ ] `AC-ARCH-03-1` — Aucun import de module I/O ou système Node.js (`fs`, `fs/promises`, `path`, `http`, `https`, `net`, `dgram`, `tls`, `dns`, `stream`, `zlib`, `os`, `child_process`, `worker_threads`, `crypto`, `vm`, `module`, `process`, avec ou sans préfixe `node:` ni sous-chemin) n'apparaît hors de `server/src/libs/` ; `server/src/index.ts` n'importe aucun de ces modules et peut enregistrer les signaux `SIGINT`/`SIGTERM` via l'API globale `process.on` (`CASE-ARCH-03-1`).
- [ ] `AC-ARCH-03-2` — Aucun accès direct à `process.env` ni à `process.cwd()` n'apparaît hors du connecteur dédié dans `server/src/libs/` ; le reste du serveur consomme la configuration validée issue du service de réunification (`services/` interprétant `config/` sur les entrées de `libs/`) (`CASE-ARCH-03-2`).
- [ ] `AC-ARCH-03-3` — Les modules de `server/src/libs/` n'importent jamais `server/src/domain/` ni `server/src/config/`, et ceux de `web/src/libs/` n'importent jamais `web/src/config/` (`CASE-ARCH-03-3`).
- [ ] `AC-ARCH-03-4` — Côté `web/src/`, les accès directs à `fetch`, `import.meta.env`, `localStorage`, `sessionStorage`, `indexedDB`, `document.cookie`, `caches`, `Blob` et `navigator.onLine` sont cantonnés à `web/src/libs/`, à l'exception explicite de `fetch` et `caches` dans `web/src/app/sw.ts` / `web/src/app/service-worker.ts` (`CASE-ARCH-03-4`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Confiner `localStorage`/`caches` dans `web/src/libs/` | Acceptée | Garantit de façon vérifiable la purge exhaustive à la déconnexion (`SPEC-AUTH-02` AC-7) et à la suppression de compte (`SPEC-AUTH-10` AC-5). |
| Ajouter une exclusion explicite pour `fetch` et `caches` dans `web/src/app/sw.ts` / `service-worker.ts` | Acceptée (26/11/2026) | Le Service Worker s'exécute dans le contexte isolé `ServiceWorkerGlobalScope` pour `SPEC-ARCH-06` (`REQ-101`, `REQ-109`) sans contourner la séparation React ↔ `libs/`. |

---

## SPEC-ARCH-04 — Inversion de contrôle, Composition Root et neutralité des erreurs HTTP

**Exigence (ownership) :** Choix d'architecture équipe (`ADR-001`, `ADR-011`)  
**Appui technique / renvois :** `REQ-103`, `REQ-105`, `REQ-106`, `REQ-114` (avec règle `R-07`)  
**Statut :** proposé  
**Version :** v1 (25/11/2026)

### Règle

> Le serveur applique l'inversion de contrôle : les services dépendent de contrats abstraits (ports/interfaces définis dans `server/src/types/`) pour accéder aux dépôts de données, aux fournisseurs de données externes (météo, données marines, vigilances, état des sentiers), au service d'envoi d'e-mails et au fournisseur optionnel d'explications IA.
> `server/src/index.ts` est l'unique Composition Root du backend : il invoque une seule fois au démarrage le service de validation de configuration (`services/`, qui réunit les lectures brutes de `libs/` et les schémas de `config/`), instancie les connecteurs concrets de `libs/`, injecte les dépendances et les valeurs de configuration validées dans les `services/`, puis injecte services et réglages dans les *factories* de `controllers/`, `middlewares/` et `routes/` Express 5, et intercepte `SIGINT` / `SIGTERM` pour arrêter proprement le serveur HTTP et libérer les connexions.
> Aucun service métier, contrôleur ou middleware (ni côté front `api/`, `stores/`, `hooks/` ou composants) n'accède directement aux lecteurs bruts d'environnement (`libs/env/`) : la configuration validée leur est injectée depuis le Composition Root (`server/src/index.ts` ou `web/src/app/main.tsx`).
> Toutes les réponses d'erreur HTTP exposées par l'API (produites par les contrôleurs et middlewares Express 5) suivent un format JSON normalisé `{ message }` sans jamais exposer de pile d'exécution brute, de détail interne de base de données ni de mot de passe (`REQ-114`).

### Portée

- Couvre le découplage entre `server/src/services/` et les implémentations concrètes de `server/src/libs/` via les interfaces de `server/src/types/` (permettant de simuler la coupure ou la péremption de chaque source en test selon `REQ-103`).
- Couvre l'injection de dépendances et de configuration validée par *factories* / paramètres dans les services, contrôleurs et middlewares (sans lecture directe de `libs/env/` ni singletons globaux mutables).
- Couvre le rôle exclusif de Composition Root de `server/src/index.ts` (backend) et `web/src/app/` (frontend, incluant la validation d'environnement client au démarrage via `web/src/services/`).
- Couvre l'arrêt gracieux sur `SIGINT` / `SIGTERM` (fermeture du serveur HTTP et du pool BDD).
- Couvre la normalisation et la neutralité sécuritaire des réponses d'erreur HTTP `{ message }` (y compris le middleware global d'erreur Express 5 et la 404 API), sans contrôle automatisé de langue.
- Couvre le principe d'isolation du harnais de test (`tests/helpers/`) : aucun appel réseau distant réel vers des API externes durant l'exécution des tests automatisés (`ADR-011`).
- Ne couvre pas les messages métier spécifiques de refus d'authentification → `SPEC-AUTH-02`, `SPEC-AUTH-04`.

### Scénarios nominaux

```gherkin
Scénario : Composition Root unique côté serveur
  Étant donné le démarrage de l'instance backend Express 5
  Quand "server/src/index.ts" s'exécute
  Alors il valide la configuration au démarrage via le service dédié de "server/src/services/" (sur les schémas de "config/" et lectures de "libs/")
  Et il instancie les connecteurs concrets et injecte dépendances et configuration validée dans les services, contrôleurs et middlewares
  Et il monte les middlewares et les routes Express 5
  Et il enregistre les handlers d'arrêt gracieux pour "SIGINT" et "SIGTERM"

Scénario : Injection d'un fournisseur externe simulé en panne
  Étant donné un service consommant une interface de fournisseur définie dans "server/src/types/"
  Quand un test injecte un doublon de test simulant une source indisponible ou périmée
  Alors le service traite la panne conformément à "R-07" et "REQ-103" sans effectuer d'appel réseau réel

Scénario : Réponse d'erreur HTTP normalisée et neutre
  Étant donné une requête invalide, non autorisée, vers une route inexistante ou provoquant une erreur interne
  Quand le middleware d'erreur Express 5 répond au client
  Alors la réponse JSON expose un champ "message" non vide
  Et elle ne contient ni stacktrace, ni requête SQL, ni mot de passe
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Exception asynchrone non capturée dans un contrôleur Express 5 | Propagée nativement au middleware global d'erreur Express 5, qui journalise côté serveur (sans mot de passe) et renvoie un code `500` avec `{ message }` générique et neutre. |
| 2 | Réception de `SIGTERM` lors d'un arrêt du processus serveur | `server/src/index.ts` cesse d'accepter de nouvelles requêtes, termine les requêtes en cours et ferme proprement la connexion à la base de données. |
| 3 | Accès à une route `/api/*` inexistante | Réponse `404` JSON `{ message }`. |

### Ce qui n'est pas défini

- *25/11/2026* — Format d'identifiant de corrélation ou de code d'erreur structuré additionnel à `{ message }` (ex. `{ code, message }`) : à fixer dans les signatures des contrôleurs.

### Critères d'acceptation

- [ ] `AC-ARCH-04-1` — Les services, contrôleurs et middlewares (via *factories*) reçoivent leurs interfaces de `server/src/types/` et leurs réglages de configuration validés par injection depuis `server/src/index.ts` (sans lecture directe de `libs/env/`), permettant de substituer chaque source externe, dépôt BDD, mailer, IA ou paramètre en test sans appel réseau réel (`CASE-ARCH-04-1`).
- [ ] `AC-ARCH-04-2` — `server/src/index.ts` est l'unique Composition Root du backend et gère l'arrêt gracieux sur `SIGINT` / `SIGTERM` (`CASE-ARCH-04-2`).
- [ ] `AC-ARCH-04-3` — Toute réponse d'erreur HTTP API (`4xx`/`5xx`) retourne un JSON `{ message }` non vide, sans stacktrace ni donnée sensible (`CASE-ARCH-04-3`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Exploiter la propagation native des promesses rejetées d'Express 5 | Acceptée | Réduit le code répétitif `try/catch` dans les contrôleurs et garantit un filet de sécurité unique sur les erreurs. |

---

## SPEC-ARCH-05 — Paramétrage externalisé et validation au démarrage

**Exigence (ownership) :** `REQ-108`, `REQ-115` (`ADR-003`)  
**Appui technique / renvois :** règles `R-03`, `R-07`, `R-12`, `R-17`, `R-20` ; renvois `SPEC-METEO-02`, `SPEC-METEO-05`, `SPEC-METEO-06`, `SPEC-CALC-01/02/06/07`, `SPEC-GPX-03`, `SPEC-AUTH-02/03/04`, `SPEC-COMP-03`  
**Statut :** proposé  
**Version :** v1 (25/11/2026)

### Règle

> Tous les paramètres configurables de l'application sont externalisés hors du code source (fichiers de configuration externes et variables d'environnement), afin qu'une modification suivie d'un redémarrage produise son effet sans modifier ni recompiler l'application.
> Le chargement et la validation s'appuient côté serveur (et selon la même symétrie côté client `web/src/` pour l'environnement navigateur `import.meta.env`) sur la séparation stricte en trois rôles :
> - `libs/` (ex. `server/src/libs/env/`, `web/src/libs/env/` et connecteur fichiers serveur) récupère de façon aveugle les variables d'environnement brutes et les fichiers de configuration ;
> - `config/` déclare exclusivement les constantes/configurations statiques et les **schémas Zod de validation** de l'environnement et des fichiers externes (zéro I/O) ;
> - un service dédié de `services/` **réunifie** l'ensemble au démarrage en interprétant les schémas de `config/` sur les entrées de `libs/` (et côté serveur en vérifiant la cohérence géométrique des zones via `domain/` et les références en base via `libs/`):
>   - toute erreur de schéma, valeur manquante/invalide ou **chevauchement de deux zones météo** provoque un **refus bloquant de démarrer** avec un motif explicite (`SPEC-METEO-02` AC-3) ;
>   - le retrait ou le renommage d'une zone météo encore référencée par un spot ou un critère du panel pilote **ne bloque pas le démarrage**, mais est **signalé explicitement** au démarrage avec la liste des éléments concernés (`SPEC-METEO-02` AC-5).

#### Inventaire exhaustif des paramètres externalisés

| Origine | Paramètres couverts |
| :--- | :--- |
| **Exigés par le CDC (`REQ-108`, `REQ-115`)** | Découpage géographique météo (zones : communes, secteurs d'altitude, stations, emprises, plages d'altitude) et limites de quotas ; paliers de VMA ; valeurs par défaut du profil (âge, poids, taille, VMA) ; seuil d'équivalence des scores trail/pêche (`R-12`) ; âge maximal de fraîcheur par type de donnée (météo, données marines, état des sentiers, vigilances). |
| **Introduits par les specs (`CALC`, `TRAIL`, `METEO`, `GPX`, `AUTH`)** | Pourcentage de VMA pour les allures (`SPEC-CALC-01`) ; plages de durée cible par palier de niveau (`SPEC-TRAIL-04`) ; fenêtre des pluies récentes (`SPEC-CALC-06`, `SPEC-METEO-05`) et durée de conservation de l'historique interne des pluies (`SPEC-METEO-05`) ; distance maximale d'un point d'eau au tracé (`SPEC-CALC-05`) ; activation et délai maximal d'attente de l'IA gratuite (`SPEC-CALC-07`) ; plafond de points, tolérance d'écart et tolérance de distance GPX (`SPEC-GPX-03`) ; nombre d'échecs avant blocage, durée du blocage, durée de validité des sessions et des liens de réinitialisation (`SPEC-AUTH-02/03/04`). |

### Portée

- Couvre la déclaration des constantes statiques et schémas Zod dans `server/src/config/` (zéro I/O), la récupération brute dans `server/src/libs/` et la réunification/validation au démarrage par un service de `server/src/services/`.
- Couvre la vérification géométrique et altimétrique d'absence de chevauchement entre zones météo au démarrage (`SPEC-METEO-02` AC-3, via `domain/`).
- Couvre la détection non bloquante et le journal de signalement des références orphelines vers une zone météo supprimée ou renommée (`SPEC-METEO-02` AC-5, via les dépôts de `libs/`).
- Couvre l'immutabilité de l'objet de configuration validé produit par le service de validation une fois injecté dans les services métier.
- Ne couvre pas les valeurs numériques métier validées à la recette (seuils de sécurité du panel pilote, grille d'équipement, grille du verdict) → validation client (`CR-001/§6`).

### Scénarios nominaux

```gherkin
Scénario : Modification d'un paramètre sans modifier le code
  Étant donné l'application démarrée avec un fichier de configuration valide
  Quand un opérateur modifie un paramètre (ex. seuil d'équivalence, âge maximal météo, palier VMA ou limite d'altitude d'une zone)
  Et redémarre l'instance backend
  Alors la nouvelle valeur est prise en compte dans les calculs suivants sans modification ni recompilation du code source

Scénario : Refus au démarrage sur chevauchement de zones météo
  Étant donné une configuration météo dans laquelle deux zones couvrent un même point géographique à la même altitude
  Quand l'instance backend démarre
  Alors le démarrage échoue de façon bloquante avec un message explicite en français nommant les zones en conflit

Scénario : Signalement non bloquant d'une zone retirée encore référencée
  Étant donné un spot de pêche ou un critère du panel pilote qui référence la zone "Z-OUEST"
  Quand "Z-OUEST" est retirée du fichier de découpage météo et que le serveur redémarre
  Alors le serveur démarre normalement
  Et un avertissement explicite liste les spots et critères dont la référence de zone est devenue invalide
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Fichier de configuration absent, illisible ou JSON/YAML mal formé | Refus bloquant au démarrage avec message explicite en français. |
| 2 | Paliers de VMA discontinus ou bornes incohérentes (ex. borne min supérieure à borne max) | Refus bloquant au démarrage par validation Zod. |
| 3 | Valeur négative ou nulle pour un âge maximal, un quota, un seuil d'échecs ou un plafond GPX | Refus bloquant au démarrage par validation Zod. |
| 4 | Commune découpée en deux secteurs d'altitude contigus (ex. $< 1500\text{ m}$ et $\ge 1500\text{ m}$) | Accepté au démarrage : la limite exacte appartient au secteur supérieur (`SPEC-METEO-02`), il n'y a pas de chevauchement. |

### Ce qui n'est pas défini

- *25/11/2026* — Format exact du fichier de configuration statique (JSON vs YAML) : à trancher dans `ADR-003`.
- *25/11/2026* — Canal exact de notification de l'équipe en cas de zone retirée référencée (journal structuré stdout au démarrage vs entrée dédiée) : à préciser dans `ADR-003`.

### Critères d'acceptation

- [ ] `AC-ARCH-05-1` — Modifier chacun des paramètres de `REQ-108` et `REQ-115` (et des paramètres additionnels listés) puis redémarrer change le comportement attendu sans modifier ni recompiler le code (`CASE-ARCH-05-1`).
- [ ] `AC-ARCH-05-2` — Une configuration invalide ou contenant deux zones météo qui se chevauchent bloque le démarrage du serveur avec un message en français (`CASE-ARCH-05-2`).
- [ ] `AC-ARCH-05-3` — Une zone retirée encore désignée par un spot ou un critère pilote n'empêche pas le démarrage et produit un signalement explicite des éléments impactés (`CASE-ARCH-05-3`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Rassembler tous les paramètres dispersés dans `CALC`, `GPX`, `AUTH`, `METEO` et `TRAIL` | Acceptée | Ferme les renvois ouverts de toutes les specs déjà rédigées dans un point unique traçable. |

---

## SPEC-ARCH-06 — Application web orientée mobile, installation sur l'écran d'accueil, hors connexion et purge locale

**Exigence (ownership) :** `REQ-101`, `REQ-109` (avec contraintes 5 et 6 ; `CR-001/Q01`, `Q27` ; `ADR-006`)  
**Appui technique / renvois :** `SPEC-AUTH-02` AC-7, `SPEC-AUTH-10` AC-5, `SPEC-METEO-06` AC-7  
**Statut :** proposé  
**Version :** v1 (25/11/2026)

### Règle

> L'interface frontend React 19 est une **application web orientée mobile** conçue en priorité pour un usage sur smartphone depuis un navigateur mobile, et propose l'**installation sur l'écran d'accueil** (approche technique PWA connectée) sur les navigateurs qui le permettent (`REQ-101`).
> L'application fonctionne uniquement connectée : en l'absence de connexion internet, elle affiche un écran dédié indiquant clairement que les informations ne sont pas disponibles et invitant à se reconnecter (`REQ-109`), distinct des messages d'indisponibilité d'une source externe (`SPEC-METEO-06`).
> Aucune donnée personnelle ni donnée métier sensible n'est mise en cache pour un usage hors ligne ; à la déconnexion (`SPEC-AUTH-02`) comme à la suppression de compte (`SPEC-AUTH-10`), l'intégralité des données personnelles éventuellement présentes dans le navigateur (stockage local, stockage de session, cookies éventuels, IndexedDB et caches de l'application) est effacée.

### Portée

- Couvre la mise en page responsive mobile-first utilisable sans défilement horizontal parasite sur smartphone.
- Couvre le manifeste Web App (`manifest.webmanifest`) et le Service Worker minimal permettant l'installation sur l'écran d'accueil sans mode hors-ligne métier.
- Couvre la détection de la perte de connexion réseau et l'affichage de l'écran dédié `REQ-109`.
- Couvre la distinction visuelle et comportementale entre perte de réseau client (`REQ-109`) et panne d'une source externe serveur (`REQ-103` / `SPEC-METEO-06`).
- Couvre le mécanisme centralisé de purge du stockage navigateur et du cache applicatif déclenché par la déconnexion (`SPEC-AUTH-02` AC-7) et la suppression de compte (`SPEC-AUTH-10` AC-5).
- Ne couvre pas un mode hors-ligne de consultation de cartes ou de prévisions → hors périmètre (`CR-001/Q27`, le fichier `.gpx` prend le relais sur le terrain).

### Scénarios nominaux

```gherkin
Scénario : Installation sur l'écran d'accueil depuis un navigateur compatible
  Étant donné un utilisateur accédant à MeteoSport depuis un navigateur mobile permettant l'installation sur l'écran d'accueil
  Quand le manifeste et le Service Worker minimal sont chargés
  Alors le navigateur reconnaît l'application web orientée mobile comme installable sur l'écran d'accueil

Scénario : Perte de connexion internet (mode avion)
  Étant donné un utilisateur connecté sur son smartphone
  Quand l'appareil perd sa connexion internet
  Alors l'application affiche l'écran d'indisponibilité hors connexion invitant à se reconnecter
  Et aucune tentative de calcul ou de connexion hors ligne n'est effectuée

Scénario : Purge locale à la déconnexion ou après suppression de compte
  Étant donné un utilisateur connecté sur un navigateur
  Quand il se déconnecte ou supprime son compte (ou effectue une action sur un autre appareil dont la session a été fermée)
  Alors aucune donnée personnelle du compte (profil, classement des sports, consentement) ne subsiste dans "localStorage", "sessionStorage", "indexedDB" ni dans les caches de l'application
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Utilisateur connecté mais une source météo externe est en panne | L'application reste accessible et affiche le message par secteur de `SPEC-METEO-06`, jamais l'écran hors connexion `REQ-109`. |
| 2 | Retour de la connexion internet après passage en mode avion | L'écran hors connexion disparaît et l'utilisateur peut reprendre sa navigation (ou se reconnecter si sa session a expiré). |
| 3 | Navigateur ne prenant pas en charge l'installation sur l'écran d'accueil | L'application reste pleinement utilisable en navigateur mobile sans erreur bloquante. |
| 4 | Appareil resté hors connexion lors de la suppression du compte depuis un autre appareil | La purge locale s'exécute dès la première action connectée sur cet appareil (`SPEC-AUTH-10`, limite assumée). |

### Ce qui n'est pas défini

- *25/11/2026* — Largeurs d'écran de référence retenues pour les tests mobile de l'équipe (ex. `360px` à `430px`) : à consigner dans le protocole de recette.
- *25/11/2026* — Bibliothèque CSS/UI utilisée côté React 19 (ex. Tailwind CSS) : à documenter dans `ADR-006`.

### Critères d'acceptation

- [ ] `AC-ARCH-06-1` — Tous les écrans applicatifs sont pleinement utilisables sur smartphone mobile et le manifeste + Service Worker minimal satisfont les critères d'installation sur l'écran d'accueil (`CASE-ARCH-06-1`).
- [ ] `AC-ARCH-06-2` — En mode avion / sans réseau, l'écran dédié `REQ-109` s'affiche et invite à se reconnecter, sans se confondre avec une panne de source externe (`CASE-ARCH-06-2`).
- [ ] `AC-ARCH-06-3` — Après déconnexion ou suppression de compte (et sur un autre appareil à sa prochaine action connectée), aucune donnée personnelle ne subsiste dans le stockage navigateur ni dans les caches de l'application (`CASE-ARCH-06-3`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Relier explicitement `SPEC-ARCH-06` à `SPEC-AUTH-02` AC-7 et `SPEC-AUTH-10` AC-5 | Acceptée | Assure la fermeture de la chaîne de traçabilité entre `AUTH` et `ARCH` sur la purge locale. |

---

## SPEC-ARCH-07 — Volumétrie de code, compacité et exemptions TSDoc

**Exigence :** Maintenabilité et revue humaine du code (Règle 3 du dépôt : *aucun code livré sans compréhension humaine* ; `ADR-001`, `ADR-011`)  
**Statut :** proposé  
**Version :** v1 (25/11/2026)

### Règle

> La base de code sous `shared/src/`, `web/src/` et `server/src/` applique un seuil unique de dimensionnement physique pour garantir la lisibilité des modules sans distinction d'extension ni double plafond :
> - **Règle de comptage des lignes physiques :** hors blocs commentaires TSDoc uniquement (`/** ... */`) ; les commentaires `//` et `/* */` non-TSDoc sont inclus ; toute séquence de lignes blanches consécutives compte pour $0$ ; chaque ligne blanche isolée compte pour $1$.
> - **Taille des fichiers (`*.ts` et `*.tsx`) :**
>   - $\le 300$ lignes $\rightarrow$ conforme sans exemption.
>   - $> 300$ lignes $\rightarrow$ conforme **uniquement** si le premier bloc TSDoc démarrant en ligne physique $1$ contient la balise `@fileExemption <motif>` accompagnée d'une raison explicite non vide ; à défaut (balise absente ou raison manquante), l'audit lève une erreur bloquante.
> - **Taille des fonctions, méthodes et composants (`*.ts` et `*.tsx`) :** mesurée sur le corps (`BlockStatement` hors lignes `{`/`}` seules, ou nœud `Expression` pour une fonction fléchée) avec la même règle de lignes physiques :
>   - $\le 300$ lignes $\rightarrow$ conforme sans exemption.
>   - $> 300$ lignes $\rightarrow$ conforme **uniquement** si le bloc TSDoc immédiatement précédent contient la balise `@functionExemption <motif>` accompagnée d'une raison explicite non vide ; à défaut (balise absente ou raison manquante), l'audit lève une erreur bloquante.
> - **Arité maximale :** toute fonction ou méthode accepte au maximum $4$ paramètres positionnels (ce qui couvre nativement les middlewares d'erreur Express 5 `(err, req, res, next)` et les callbacks standard). Au-delà, les arguments sont regroupés dans un objet d'options typé (y compris les props des composants React, qui n'acceptent qu'un objet `props`).

### Portée

- Couvre le seuil unique de taille ($300$ lignes) des fichiers `.ts` et `.tsx` dans `shared/src/`, `web/src/` et `server/src/`.
- Couvre le seuil unique de taille ($300$ lignes) des fonctions, méthodes et composants React dans `.ts` et `.tsx`.
- Couvre l'exigence obligatoire du couple drapeau + raison (`@fileExemption <motif>` / `@functionExemption <motif>`) au-delà de $300$ lignes.
- Couvre le plafonnement d'arité ($\le 4$ paramètres positionnels).
- Ne couvre pas le typage statique → `SPEC-ARCH-08`.
- Ne couvre pas la complexité cyclomatique et le nommage → `SPEC-ARCH-09`.

### Scénarios nominaux

```gherkin
Scénario : Contrôle du seuil de 300 lignes par fichier
  Étant donné un fichier source ".ts" ou ".tsx" sous "shared/src/", "web/src/" ou "server/src/"
  Quand on mesure son nombre de lignes physiques selon la règle de comptage
  Alors si le fichier fait au plus 300 lignes il est conforme sans exemption
  Et si le fichier dépasse 300 lignes il n'est conforme que si son premier bloc TSDoc en ligne 1 contient "@fileExemption" suivi d'une raison explicite

Scénario : Contrôle du seuil de 300 lignes par fonction ou composant
  Étant donné une fonction, méthode ou composant React déclaré dans ".ts" ou ".tsx"
  Quand on mesure le nombre de lignes physiques de son corps
  Alors s'il fait au plus 300 lignes il est conforme sans exemption
  Et s'il dépasse 300 lignes il n'est conforme que si le bloc TSDoc immédiatement précédent contient "@functionExemption" suivi d'une raison explicite

Scénario : Contrôle de l'arité maximale
  Étant donné une fonction ou méthode déclarée dans le code applicatif
  Quand on compte ses paramètres positionnels
  Alors elle en accepte au plus 4, sinon elle utilise un objet d'options typé
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Fichier `.ts` ou `.tsx` de $300$ lignes sans `@fileExemption` | Conforme : la limite de $300$ lignes est incluse. |
| 2 | Fichier `.ts` ou `.tsx` de $301$ lignes sans `@fileExemption` en ligne 1 | Échec bloquant de l'audit d'architecture. |
| 3 | Fichier ou fonction $> 300$ lignes avec `@fileExemption` / `@functionExemption` mais sans texte de raison | Échec bloquant : le drapeau doit obligatoirement être accompagné d'une raison explicite. |
| 4 | Fichier ou fonction $> 300$ lignes avec `@fileExemption <motif>` (L1) ou `@functionExemption <motif>` (TSDoc précédent) | Conforme (et consigné dans le registre des exemptions du rapport). |
| 5 | Fonction métier acceptant 5 paramètres positionnels (`(a, b, c, d, e)`) | Rejetée : refactoring obligatoire vers `(options: OptionsType)`. |

### Ce qui n'est pas défini

- *25/11/2026* — Aucun point ouvert : seuil unique à $300$ lignes avec exemption documentée (`flag` + `raison`), sans double plafond.

### Critères d'acceptation

- [ ] `AC-ARCH-07-1` — Tout fichier `.ts` ou `.tsx` sous `shared/src/`, `web/src/` et `server/src/` respecte la limite de $300$ lignes physiques, ou porte `@fileExemption <motif>` (balise et raison non vide) dans son premier bloc TSDoc en ligne 1 (`CASE-ARCH-07-1`).
- [ ] `AC-ARCH-07-2` — Toute fonction, méthode ou composant React (`.ts` et `.tsx`) respecte la limite de $300$ lignes physiques, ou porte `@functionExemption <motif>` (balise et raison non vide) dans le bloc TSDoc immédiatement précédent (`CASE-ARCH-07-2`).
- [ ] `AC-ARCH-07-3` — Aucune fonction ni méthode ne déclare plus de $4$ paramètres positionnels (`CASE-ARCH-07-3`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Unifier le seuil à 300 lignes sans double limite ni distinction `.ts`/`.tsx` | Acceptée | Simplifie la règle : $\le 300$ conforme d'office, $> 300$ toléré si justifié par le flag d'exemption et une raison explicite. |

---

## SPEC-ARCH-08 — Typage strict, bannissement de `any` et immutabilité des entrées

**Exigence (ownership) :** Choix d'architecture équipe (`ADR-001`, `ADR-008`)  
**Appui technique / renvois :** `REQ-107`, `REQ-114`  
**Statut :** proposé  
**Version :** v1.1 (26/11/2026)

### Règle

> Le code source des trois workspaces (`shared/src/`, `web/src/`, `server/src/`) est compilé en mode TypeScript strict (`strict: true`, `verbatimModuleSyntax: true`) et applique trois règles non négociables :
> - **Bannissement absolu de `any` (`no-explicit-any`) :** le mot-clé `any` est interdit partout (déclarations, paramètres, génériques, casts). Toute donnée dynamique ou externe (réponses d'API météo, JSON importés, payloads HTTP) est typée `unknown` puis validée par un schéma Zod de `shared/src/schemas/` (ou par affinage natif TypeScript).
> - **Immutabilité des entrées :** aucune fonction ne mute en place un objet ou un tableau reçu en paramètre ; toute transformation retourne une nouvelle structure.
> - **Types de retour explicites ou inférés :** les annotations de type de retour sont libres (sans balise d'exemption) et recommandées sur les exports publics, fonctions récursives ou frontières inter-workspaces afin de localiser immédiatement les dérives de contrat et d'accélérer la compilation `tsc`, tout en s'appuyant sur `strict: true`, zéro `any` et la validation Zod.

### Portée

- Couvre l'interdiction absolue de `any` dans `shared/src/`, `web/src/` et `server/src/`.
- Couvre la compilation stricte (`strict: true`, `verbatimModuleSyntax: true`) et la validation par schémas Zod (source unique de vérité) de toute entrée externe `unknown`.
- Couvre l'absence de mutation *in-place* des arguments de fonctions, en particulier dans `server/src/domain/` et `shared/src/utils/`.
- Couvre la liberté d'annotation explicite ou d'inférence des types de retour (sans `@returnTypeExemption`).
- Ne couvre pas les plafonds de taille → `SPEC-ARCH-07`.
- Ne couvre pas la complexité et le nommage → `SPEC-ARCH-09`.

### Scénarios nominaux

```gherkin
Scénario : Bannissement de any et validation des entrées externes
  Étant donné l'ensemble des fichiers TypeScript et TSX sous "shared/src/", "web/src/" et "server/src/"
  Quand on analyse l'AST à la recherche du type "any" et qu'on compile en mode "strict: true"
  Alors aucune occurrence de "any" n'est présente
  Et toute donnée issue d'une requête HTTP ou d'une API externe est validée depuis "unknown" par un schéma Zod

Scénario : Immutabilité des paramètres de fonctions
  Étant donné une fonction pure de "server/src/domain/" ou "shared/src/utils/" recevant un objet ou un tableau
  Quand la fonction est exécutée
  Alors la structure passée en entrée reste strictement inchangée
  Et une nouvelle structure est retournée
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Cast `(payload as any)` pour contourner une erreur de typage d'une API météo externe | Rejeté : utiliser `unknown` puis `schema.safeParse(payload)`. |
| 2 | Mutation directe d'un tableau reçu en argument (`trails.sort(...)` ou `items.push(...)`) | Rejetée : utiliser une copie (`[...trails].sort(...)` ou `toSorted`). |
| 3 | Annotation explicite du type de retour sur une fonction exportée, récursive ou inter-workspaces | Autorisée sans balise d'exemption : les annotations de retour sont libres (et recommandées sur les contrats publics). |

### Ce qui n'est pas défini

- *25/11/2026* — Mécanisme exact de contrôle de l'immutabilité dans `CASE-ARCH-08-2` (`readonly` / règle ESLint statique et/ou `Object.freeze` en test unitaire sur `domain/`) : à préciser dans `ADR-011`.

### Critères d'acceptation

- [ ] `AC-ARCH-08-1` — Aucune occurrence du type `any` n'existe dans `shared/src/`, `web/src/` et `server/src/` (`CASE-ARCH-08-1`).
- [ ] `AC-ARCH-08-2` — Les paramètres reçus par les fonctions métier et utilitaires ne subissent aucune mutation *in-place* (`CASE-ARCH-08-2`).
- [ ] `AC-ARCH-08-3` — Les trois workspaces compilent sans erreur sous `strict: true` et `verbatimModuleSyntax: true`, et les entrées externes `unknown` sont validées par schéma Zod sans exigence d'exemption sur les types de retour (`CASE-ARCH-08-3`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Supprimer l'interdiction des types de retour explicites (`@returnTypeExemption`) | Acceptée (26/11/2026) | Forcer l'inférence partout et exiger `@returnTypeExemption` dès `TS2742`/`TS4023` ou une récursion est contre-productif en monorepo ; `strict: true`, zéro `any` et la validation Zod suffisent à garantir la sûreté. |

---

## SPEC-ARCH-09 — Complexité algorithmique, conventions de nommage et documentation TSDoc

**Exigence :** Lisibilité, maintenabilité et compréhension humaine (Règle 3 du dépôt ; `ADR-001`, `ADR-011`)  
**Statut :** proposé  
**Version :** v1 (25/11/2026)

### Règle

> Le code source des trois workspaces (`shared/src/`, `web/src/`, `server/src/`) obéit à des normes strictes de simplicité, d'uniformité de nommage et de documentation :
> - **Complexité cyclomatique :** bornée à $CC \le 10$ par fonction, selon la formule $CC = 1 + \sum \text{contributions}$ (`IfStatement`, `ForStatement`, `ForInStatement`, `ForOfStatement`, `WhileStatement`, `DoWhileStatement`, `CatchClause`, `ConditionalExpression`, `&&`/`||`, `SwitchCase` incluant `default`). Au-delà, dérogation obligatoire via `@complexityExemption <motif>` dans le bloc TSDoc immédiatement précédent.
> - **Profondeur d'imbrication :** bornée à $\le 3$ niveaux maximum (non exemptable) sur les nœuds de contrôle (`if`, `switch`, boucles, `try`, ternaire), réinitialisée à $0$ dans chaque fonction imbriquée, imposant les clauses de garde (*early returns*).
> - **Nommage des fichiers :** format `kebab-case.suffixe.ts` normalisé par couche (`*.constants.ts`, `*.schema.ts`, `*.types.ts`, `*.utils.ts`, `*.engine.ts` ou `*.helper.ts` pour les sous-modules purs découpés sous `domain/`, `*.lib.ts`, `*.provider.ts`, `*.repository.ts`, `*.config.ts`, `*.service.ts`, `*.controller.ts`, `*.middleware.ts`, `*.routes.ts`, `*.api.ts`, `*.store.ts`, `*.hook.ts`, `service-worker.ts` / `sw.ts`, `index.ts`), et `kebab-case.tsx` (ou `App.tsx`, `main.tsx`) pour les composants, layouts et pages React 19.
> - **Nommage des identifiants :** fonctions/méthodes/variables en `camelCase` ; symboles de composants React en `PascalCase` (dans des fichiers `kebab-case.tsx`) ; custom hooks préfixés `use*` ; booléens préfixés `is*`, `has*`, `should*` ou `can*` ; constantes globales en `UPPER_SNAKE_CASE` ; types, interfaces et classes en `PascalCase`.
> - **Documentation TSDoc :** obligatoire sur tous les exports publics :
>   - fonctions, méthodes, custom hooks et composants React exportés : description + `@param` si arité $> 0$ + description du retour (`@returns`) + `@throws` si la fonction lève une exception ;
>   - constantes, schémas Zod, types et interfaces exportés : description TSDoc (sans `@param`, retour ni `@throws`).
> - **Zéro effet de bord à l'import :** aucun module n'exécute d'instruction d'I/O, de timer ou de démarrage serveur lors de son importation (seuls `server/src/index.ts`, `web/src/app/main.tsx` et le point d'entrée du Service Worker déclenchent le démarrage).

### Portée

- Couvre le contrôle de la complexité cyclomatique ($CC \le 10$) et de la profondeur d'imbrication ($\le 3$).
- Couvre la nomenclature normalisée des fichiers et des identifiants sur `shared/src/`, `web/src/` et `server/src/` (hors fichiers de déclarations ambiants `*.d.ts` comme `vite-env.d.ts`).
- Couvre la présence de blocs TSDoc valides sur tous les exports publics.
- Couvre l'absence d'effet de bord à l'importation des modules.
- Ne couvre pas les plafonds de lignes et d'arité → `SPEC-ARCH-07`.
- Ne couvre pas la réconciliation avec les signatures → `SPEC-ARCH-10`.

### Scénarios nominaux

```gherkin
Scénario : Contrôle de la complexité cyclomatique et de l'imbrication
  Étant donné une fonction définie sous "shared/src/", "web/src/" ou "server/src/"
  Quand on analyse son graphe de contrôle et sa profondeur d'imbrication
  Alors sa complexité cyclomatique est inférieure ou égale à 10 (ou documentée par "@complexityExemption")
  Et sa profondeur d'imbrication ne dépasse jamais 3 niveaux

Scénario : Conformité du nommage et de la documentation TSDoc
  Étant donné les fichiers et symboles exportés du monorepo
  Quand on exécute l'audit de conventions
  Alors chaque fichier respecte le suffixe de sa couche en "kebab-case"
  Et les identifiants de composants React sont en "PascalCase" (fichiers en "kebab-case.tsx"), les hooks en "use*", les booléens en "is*/has*/should*/can*"
  Et chaque export public est précédé d'un bloc TSDoc conforme
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Fonction avec $CC = 12$ sans `@complexityExemption` | Échec : découpage ou justification TSDoc obligatoire. |
| 2 | Fonction avec 4 niveaux d'imbrication (ex. `if` dans `for` dans `if` dans `try`) | Échec non exemptable : refactoring par *early returns* ou extraction de sous-fonction. |
| 3 | Module de `libs/` ouvrant automatiquement une connexion BDD dès son `import` | Rejeté : la connexion doit être initiée explicitement par une fonction appelée depuis `server/src/index.ts`. |

### Ce qui n'est pas défini

- *25/11/2026* — Style des commentaires internes de clarification dans le corps des fonctions : libre, dans le respect de la volumétrie `SPEC-ARCH-07`.

### Critères d'acceptation

- [ ] `AC-ARCH-09-1` — Chaque fonction respecte $CC \le 10$ (ou `@complexityExemption`) et une profondeur d'imbrication $\le 3$ sans exemption (`CASE-ARCH-09-1`).
- [ ] `AC-ARCH-09-2` — Tous les fichiers et symboles respectent les conventions de nommage de la règle (`CASE-ARCH-09-2`).
- [ ] `AC-ARCH-09-3` — Tous les exports publics portent un bloc TSDoc complet et aucun module ne produit d'effet de bord à l'importation (`CASE-ARCH-09-3`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Adapter la liste des suffixes aux couches Express 5 / React 19 / Zod | Acceptée | Aligne directement le nommage sur `SPEC-ARCH-01` (`*.schema.ts`, `*.engine.ts`, `*.routes.ts`, `*.middleware.ts`, `*.hook.ts`, `*.store.ts`). |

---

## SPEC-ARCH-10 — Conformité d'inventaire avec les signatures (`@pendingAudit`) et rapport d'audit (`reports/arch/`)

**Exigence :** Gouvernance du dépôt et traçabilité du kit TDD (`README.md` §1 et §3 ; `tdd/docs/signature/` ; `ADR-011`)  
**Statut :** proposé  
**Version :** v1 (25/11/2026)

### Règle

> L'intégrité de l'arborescence est contrôlée par réconciliation automatique entre l'ensemble des fichiers sources réels de `shared/src/`, `web/src/` et `server/src/` ($L_{\text{code}}$) et les tableaux d'inventaire officiels de `tdd/docs/signature/` délimités par `<!-- SIGNATURE-INVENTORY-START -->` et `<!-- SIGNATURE-INVENTORY-END -->` ($L_{\text{doc}}$) :
> 1. **Échecs bloquants :** tout fichier déclaré dans $L_{\text{doc}}$ absent du disque ; tout fichier présent dans $L_{\text{code}}$ absent de $L_{\text{doc}}$ sans balise `@pendingAudit <motif>` (hors artefacts volatils `*.generated.ts` et déclarations `*.d.ts`) ; tout fichier portant `@deprecated` encore présent dans $L_{\text{doc}}$.
> 2. **Avertissements tolérés (sans bloquer le build) :** fichier portant `@pendingAudit <motif>` (en cours d'homologation) ou fichier `@deprecated` déjà retiré de $L_{\text{doc}}$ (dette résiduelle à purger).
> 3. **Interdiction des suffixes destructeurs :** les renommages `*.added.ts` / `*.del.ts` sont proscrits ; toute transition passe par balise TSDoc d'en-tête.
> 4. **Rapport d'audit opposable :** chaque exécution de la suite d'audit d'architecture génère automatiquement `reports/arch/rapport-arch.md` (revue humaine) et `reports/arch/arch-report.json` (exploitation automatisée), consignant : synthèse exécutive (horodatage, statut global `SUCCÈS` / `AVERTISSEMENTS` / `ÉCHEC`), bilan d'inventaire $L_{\text{code}} \leftrightarrow L_{\text{doc}}$, matrice de conformité du Double DAG, registre exhaustif des exemptions TSDoc actives (`@fileExemption`, `@functionExemption`, `@complexityExemption`) avec fichier/ligne/symbole/motif, et liste des erreurs bloquantes et métriques ($CC$ max, décompte de `any`).

### Portée

- Couvre l'extraction machine-lisible de $L_{\text{doc}}$ depuis `tdd/docs/signature/` via les balises `<!-- SIGNATURE-INVENTORY-START -->` / `<!-- SIGNATURE-INVENTORY-END -->`.
- Couvre la réconciliation bidirectionnelle $L_{\text{code}} \leftrightarrow L_{\text{doc}}$ sur les sources TypeScript (`*.ts`, `*.tsx`) des trois workspaces (`shared/src/`, `web/src/`, `server/src/`), en excluant `dist/`, `node_modules/`, `reports/`, `*.d.ts`, `*.generated.ts`, les feuilles de style (`*.css`) et les assets statiques (`manifest.webmanifest`, images).
- Couvre la création automatique de `reports/arch/` et la génération conjointe de `rapport-arch.md` et `arch-report.json`.
- Ne couvre pas l'archivage historique multi-versions des rapports (chaque exécution met à jour le rapport courant dans `reports/arch/`).

### Scénarios nominaux

```gherkin
Scénario : Réconciliation conforme entre le code et les signatures
  Étant donné les tableaux d'inventaire délimités dans "tdd/docs/signature/"
  Quand l'audit d'architecture scanne "shared/src/", "web/src/" et "server/src/"
  Alors chaque fichier déclaré dans les signatures existe à son chemin exact
  Et aucun fichier non déclaré sans "@pendingAudit" n'existe sur le disque
  Et aucun fichier "@deprecated" ne figure dans les signatures

Scénario : Génération des rapports d'audit sous reports/arch/
  Étant donné l'exécution complète de la suite de tests d'architecture
  Quand tous les contrôles sont terminés
  Alors "reports/arch/rapport-arch.md" et "reports/arch/arch-report.json" sont générés
  Et ils contiennent le statut global, le bilan d'inventaire, la matrice du Double DAG et le registre complet des exemptions TSDoc
```

### Cas limites

| # | Situation | Comportement attendu |
|---|---|---|
| 1 | Fichier déclaré dans `tdd/docs/signature/` manquant sur le disque | Échec bloquant (`ÉCHEC`) listant le fichier manquant dans le rapport. |
| 2 | Fichier créé dans `server/src/` hors signature sans `@pendingAudit` | Échec bloquant (`ÉCHEC`) listant le fichier non autorisé. |
| 3 | Fichier annoté à la fois `@pendingAudit` et `@deprecated` | Rejet bloquant pour incohérence de statut. |
| 4 | Répertoire `reports/arch/` absent avant le lancement de l'audit | Créé automatiquement sans erreur. |
| 5 | Aucune exemption TSDoc présente dans le code | Le registre des exemptions indique explicitement « Aucune exemption active requise ». |

### Ce qui n'est pas défini

- *25/11/2026* — Format exact des identifiants de modules dans les tableaux de signature (ex. `SHD-001`, `WEB-001`, `SRV-001`) : défini lors de la rédaction de `tdd/docs/signature/` le 25/11/2026.

### Critères d'acceptation

- [ ] `AC-ARCH-10-1` — Le harnais extrait $L_{\text{doc}}$ depuis les balises `SIGNATURE-INVENTORY-START/END` et échoue de manière bloquante sur tout fichier manquant, tout fichier intrus sans `@pendingAudit`, ou tout fichier `@deprecated` présent dans $L_{\text{doc}}$ (`CASE-ARCH-10-1`).
- [ ] `AC-ARCH-10-2` — Les fichiers `@pendingAudit` ou `@deprecated` hors signature produisent un `AVERTISSEMENT` sans bloquer le build (`CASE-ARCH-10-2`).
- [ ] `AC-ARCH-10-3` — Les fichiers `reports/arch/rapport-arch.md` et `reports/arch/arch-report.json` sont générés à chaque exécution avec la synthèse, le bilan d'inventaire, la matrice du Double DAG, les avertissements et le registre complet des exemptions TSDoc (`CASE-ARCH-10-3`).

### Revue IA

| Remarque de l'IA | Décision | Motif |
|---|---|---|
| Générer les rapports dans `reports/arch/` au lieu de `out/arch/` | Acceptée | Aligne la sortie sur l'arborescence officielle du projet (`reports/` défini dans `README.md` §3). |
| Supprimer la tolérance historique `*.added.ts` / `*.del.ts` | Acceptée | Projet démarrant de zéro : autant appliquer directement la gouvernance propre `@pendingAudit` / `@deprecated`. |