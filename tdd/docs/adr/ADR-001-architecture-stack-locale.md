# ADR-001 — Architecture applicative, stack technique et déploiement local Docker

**Statut :** proposé
**Date :** 25/11/2026
**Décidé par :** TiBenoit, MaxLaMenace, Ivan

---

## Contexte

Le projet **MeteoSport** doit être livré dans un délai court (fin de cycle le 09/12/2026) par une équipe de 3 développeurs, avec un périmètre fonctionnel complet en *Must* réparti sur 10 domaines (`ARCH`, `AUTH`, `REF`, `METEO`, `TRAIL`, `CALC`, `GPX`, `PECHE`, `COMP`, `ADMIN`).

Plusieurs contraintes structurent le choix d'architecture, de compilation et de déploiement local :

- **Exécution locale à coût zéro (`REQ-102`, `REQ-111`, `CR-001/Q07, Q28, Q37, Q41`, `SPEC-ARCH-11`)** : l'application doit pouvoir être démontrée de bout en bout en local (`localhost`), sans hébergement payant ni dépense d'infrastructure.
- **Séparation en deux instances (contrainte d'architecture équipe, `SPEC-ARCH-01`, `SPEC-ARCH-04`)** : le frontend (application compilée) et le backend (API métier) doivent tourner sur deux instances distinctes, afin d'isoler le service des fichiers statiques de la logique métier et de préparer une éventuelle mise en ligne ultérieure.
- **Application web orientée mobile (`REQ-101`, `REQ-109`, `SPEC-ARCH-06`)** : interface fluide sur smartphone proposant l'installation sur l'écran d'accueil *(choix technique d'équipe : PWA connectée, sans mode hors-ligne métier)*, avec gestion explicite de l'absence de réseau.
- **Modularité alignée sur le kit TDD (`SPEC-ARCH-01` à `SPEC-ARCH-03`, `SPEC-ARCH-07` à `SPEC-ARCH-09`)** : l'organisation du code doit refléter les 10 domaines spécifiés (`tdd/specs/`) et les signatures d'architecture (`tdd/docs/signature/` *(gabarits en place, à rédiger avant implémentation)*). La stratégie de tests automatisés est traitée séparément dans `ADR-011`.

## Options envisagées

### Option A — Double instance Docker : Backend Express 5 (Node.js / TypeScript) + Frontend React 19 compilé (Vite + Nginx)

| | |
|---|---|
| Ce qu'elle apporte | Respecte strictement la séparation en deux instances via deux conteneurs Docker dédiés orchestrés par Docker Compose. Compilation reproductible (builds multi-stages Docker : bundle statique Vite pour React 19, compilation TypeScript pour Express 5). Langage unique (**TypeScript**) sur toute la chaîne facilitant le partage de contrats `Zod` et de types entre front (`web/src/`) et back (`server/src/`) via le workspace partagé (`shared/src/`, `SPEC-ARCH-01`). Proxy inverse `/api` possible directement sur l'instance Nginx du front pour simplifier la gestion des cookies de session et éviter les frictions CORS en local. |
| Ce qu'elle coûte | Mise en place et maintenance de deux `Dockerfile` et d'un `docker-compose.yml` local. Express 5 étant minimaliste, le respect du monorepo à 3 workspaces (`shared/src/`, `web/src/`, `server/src/`), du Double DAG par couches techniques (`SPEC-ARCH-01` à `SPEC-ARCH-09`) et de la validation `Zod` des entrées API doit être garanti par le contrôle statique et les tests. |
| Ce qu'elle rend difficile plus tard | Un rendu côté serveur (SSR) pour du SEO public nécessiterait de remplacer le build statique par un serveur Node front (non pertinent en V1, toute consultation exigeant un compte authentifié selon `R-16`). |

### Option B — Double processus local sans conteneurisation (scripts Node + serveur statique sur l'hôte)

| | |
|---|---|
| Ce qu'elle apporte | Aucune dépendance à Docker ; démarrage direct via les scripts `npm` sur le poste de développement. |
| Ce qu'elle coûte | Risque fort d'écarts d'environnement entre les 3 postes de l'équipe et le poste de démonstration (versions de Node, ports, dépendances système pour la base de données ou les outils annexes). Déploiement local moins proche d'une architecture deux instances isolées. |
| Ce qu'elle rend difficile plus tard | Reproduire à l'identique l'environnement de démonstration chez le client ou basculer vers un hébergement conteneurisé après validation locale. |

### Option C — Framework full-stack monolithique en une seule instance (ex. Next.js)

| | |
|---|---|
| Ce qu'elle apporte | Un seul artefact à compiler et un seul serveur à démarrer en local, sans configuration de proxy inter-instances. |
| Ce qu'elle coûte | Ne respecte pas la contrainte de séparation en deux instances distinctes (front compilé / back API). Couplage plus fort entre la couche UI et les moteurs métier. |
| Ce qu'elle rend difficile plus tard | Déployer, faire évoluer ou exposer le backend indépendamment du frontend lors d'une mise en production ultérieure. |

## Décision

Nous retenons **l'Option A** : un déploiement local via une **double instance Docker** orchestrée par **Docker Compose**, adossée à un **monorepo `npm workspaces` à 3 workspaces** (`shared/src/`, `web/src/`, `server/src/`) structuré en **Double DAG par couches techniques** (`SPEC-ARCH-01` à `SPEC-ARCH-09`) : une instance **frontend React 19 (TypeScript, `web/src/`) compilée avec Vite et servie par Nginx**, une instance **backend Express 5 (Node.js LTS / TypeScript, `server/src/`, avec `server/src/index.ts` comme unique Composition Root)** et un workspace partagé isomorphe **`shared/src/`** (schémas `Zod` et types dérivés).

**Sous-décision — Gestionnaire de workspaces (`SPEC-ARCH-01`) :** nous retenons **`npm workspaces`** (nativement inclus avec Node.js LTS, à coût nul selon `REQ-102` / Contrainte 2), avec un unique `package-lock.json` versionné à la racine et installation reproductible via `npm ci` dans les `Dockerfile` et la CI, en cohérence directe avec `ADR-011` et `ADR-012`. *(Option écartée : `pnpm workspaces`, qui ajouterait un outil hors distribution Node.js standard et imposerait d'adapter `ADR-011`, `ADR-012` et les images Docker.)*

## Raisons

- **Respect exact de la contrainte d'instances séparées et du Double DAG** :
  - **Instance 1 (Frontend — conteneur Docker dédié)** : image multi-stage qui installe les dépendances depuis le `package-lock.json` racine via `npm ci` (`npm workspaces`), compile l'application React 19 (`web/src/` et `shared/src/`) via Vite en fichiers statiques optimisés (`dist/`), puis les sert via un conteneur **Nginx** léger configuré pour le routage SPA et le proxy inverse `/api` vers l'instance backend.
  - **Instance 2 (Backend — conteneur Docker dédié)** : image multi-stage qui installe les dépendances via `npm ci` (`npm workspaces`), compile le code TypeScript (`shared/src/` et `server/src/`) et exécute l'API **Express 5** sur Node.js LTS *(version unique verrouillée via `.nvmrc`, `package-lock.json` et `npm ci`, `ADR-012`)*, exposée sur le réseau interne Docker et organisée en couches techniques selon le Double DAG (`domain/`, `libs/`, `config/`, `services/`, `controllers/`, `middlewares/`, `routes/`, `SPEC-ARCH-01` à `SPEC-ARCH-09`), avec `server/src/index.ts` comme unique Composition Root.
- **Démonstration locale fiable et à coût zéro (`REQ-102`, `REQ-111`, `SPEC-ARCH-11`)** : un seul `docker compose up --build` démarre les deux instances (ainsi que les services locaux de persistance et de capture d'e-mails définis dans `ADR-002` et `ADR-004`, et via un profil dédié le service `db-test` d'`ADR-011` ; la connexion optionnelle à une API Ollama externe d'`ADR-009` passe uniquement par variables d'environnement sans conteneur ni modèle géré dans le projet) de manière identique sur chaque poste, sans aucun hébergement payant.
- **Cohérence technique sur un délai court (09/12/2026)** : un langage unique (TypeScript) sur les deux instances permet à chaque membre de l'équipe d'intervenir sur le front comme sur le back et d'aligner le code sur les signatures (`tdd/docs/signature/`, `SPEC-ARCH-08`).
- **Fiabilité d'Express 5 et React 19** : Express 5 propage nativement les promesses rejetées dans les routes asynchrones (sécurisant le routage des erreurs asynchrones vers le middleware normalisé `{ message }` de `SPEC-ARCH-04` / `REQ-114`, en complément du repli métier sans valeur inventée pour `REQ-103` / `ADR-005`) et React 19 offre un socle moderne pour l'interface mobile-first (`REQ-101`, `SPEC-ARCH-06`).

## Conséquences acceptées

- **Prérequis Docker local** : chaque poste de développement et le poste de démonstration client doivent disposer de Docker et Docker Compose *(moteur Docker / runtime Compose gratuit ou libre, sans licence payante — Contrainte 2, `SPEC-ARCH-11`, en appui de `REQ-102` / `REQ-111`)*.
- **Cycle de compilation en double instance et monorepo `npm workspaces`** : en développement quotidien, le rechargement à chaud (Vite dev server / `tsx watch`) peut être utilisé via un profil Docker Compose dédié, tandis que la recette et la démonstration client s'exécutent impérativement sur les images compilées (build de production). Les `Dockerfile` multi-stages s'appuient sur le `package-lock.json` racine via `npm ci` et résolvent le workspace `shared/` avant `web/` et `server/`.
- **Respect du Double DAG à 3 workspaces et validation `Zod`** : Express 5 et React 19 n'imposant pas d'architecture applicative, l'organisation du code est cadrée par le monorepo à 3 workspaces (`shared/src/`, `web/src/`, `server/src/`) et le Double DAG par couches techniques (`SPEC-ARCH-01` à `SPEC-ARCH-09`), avec `server/src/index.ts` comme unique Composition Root, `shared/src/` comme source unique de vérité des schémas `Zod` et des types dérivés (`SPEC-ARCH-08`) et vérification statique dans `ADR-011` / `ADR-012` ; les signatures (`tdd/docs/signature/`) ne conservent que le détail d'inventaire (`SPEC-ARCH-10`).
- **Configuration réseau inter-conteneurs** : l'instance Nginx du frontend doit router `/api` vers l'instance Express 5 sur le réseau Docker interne en préservant les en-têtes nécessaires aux sessions (`ADR-004` : en-têtes `X-Forwarded-*` avec `trust proxy` ; `ADR-006` : en-têtes `Cache-Control` sur `sw.js`/`index.html` et distinction des erreurs `502`/`504`).

## Ce qui nous ferait revenir dessus

- L'impossibilité technique d'installer ou d'exécuter Docker sur le poste retenu pour la démonstration locale client (`REQ-111`), ce qui imposerait de basculer temporairement sur l'Option B (deux processus locaux lancés par script, accompagnés de PostgreSQL/PostGIS et Mailpit locaux selon `ADR-002` et `ADR-004`) sans remettre en cause Express 5 ni React 19.
- Une incompatibilité bloquante d'Express 5 ou React 19 avec une dépendance critique du projet (cartographie, sécurité ou sérialisation GPX) impossible à résoudre en moins d'une demi-journée.