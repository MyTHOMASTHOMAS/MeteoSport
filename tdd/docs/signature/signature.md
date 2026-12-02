# Rapport Final de Signature d'Architecture Technique — Monorepo `shared/` · `web/` · `server/`

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Référentiel :** [`cahier-des-charges-v1.md`](../cdc/cahier-des-charges-v1.md) (v1.3 du 24/11/2026), [`sommaire.md`](../../specs/sommaire.md) des spécifications et les dix fichiers de domaine (`ARCH`, `AUTH`, `REF`, `METEO`, `TRAIL`, `CALC`, `GPX`, `PECHE`, `COMP`, `ADMIN`), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-01` à `SPEC-ARCH-11`), décisions [`ADR-001`](../adr/ADR-001-architecture-stack-locale.md) à [`ADR-012`](../adr/ADR-012-controle-qualite-statique.md) (toutes au statut « proposé »), diagrammes de cas d'utilisation ([`tdd/docs/uml/`](../uml/)), revue de cohérence des ADR (`collab/MaxLaMenace/revue-coherence-adr.md`, points A-01 à A-11).

### Signatures détaillées par couche

| Workspace | Couches (niveaux) | Document | Fichiers |
| :--- | :--- | :--- | ---: |
| `shared/` | `constants` · `schemas` · `types` · `utils` | [`signature-shared.md`](./signature-shared.md) | 40 |
| `server/` | `types/` · `utils/` (N0–N1) | [`signature-server-fondations.md`](./signature-server-fondations.md) | 20 |
| `server/` | `domain/` (N2) | [`signature-server-domain.md`](./signature-server-domain.md) | 60 |
| `server/` | `libs/` (N2) | [`signature-server-libs.md`](./signature-server-libs.md) | 28 |
| `server/` | `config/` (N2) | [`signature-server-config.md`](./signature-server-config.md) | 8 |
| `server/` | `services/` (N3) | [`signature-server-services.md`](./signature-server-services.md) | 35 |
| `server/` | `controllers/` · `middlewares/` (N4) | [`signature-server-controllers.md`](./signature-server-controllers.md) | 22 |
| `server/` | `routes/` (N5) · racine et `cli/` (N6) | [`signature-server-src.md`](./signature-server-src.md) | 17 |
| `web/` | `constants/` · `types/` · `utils/` (N0–N1) | [`signature-web-fondations.md`](./signature-web-fondations.md) | 12 |
| `web/` | `libs/` · `config/` (N2) · `services/` (N3) | [`signature-web-infra.md`](./signature-web-infra.md) | 14 |
| `web/` | `api/` · `stores/` (N4) · `hooks/` (N5) | [`signature-web-etat.md`](./signature-web-etat.md) | 35 |
| `web/` | `components/ui/` (N6) · `components/features/` (N7) | [`signature-web-components.md`](./signature-web-components.md) | 54 |
| `web/` | `layouts/` (N8) · `pages/` (N9) · `app/` (N10) | [`signature-web-src.md`](./signature-web-src.md) | 26 |
| **Total** | | | **371** |

Les décomptes ci-dessus sont tirés des tableaux d'inventaire des signatures de couche. Ce document n'a pas de bloc `SIGNATURE-INVENTORY` : il ne liste que des dossiers, et un dossier déclaré comme fichier ferait échouer la réconciliation de `SPEC-ARCH-10`.

---

## 1. Contexte, Rôle & Principes Directeurs

MeteoSport est une application web orientée mobile, démontrée en local à coût nul (`REQ-102`, `REQ-111`), livrée en deux instances Docker : un frontend React 19 compilé par Vite et servi par Nginx, et un backend Express 5 sur Node.js (`ADR-001`). Le code est un monorepo de trois workspaces, `shared`, `web` et `server`, dont les dépendances forment un **Double DAG** (`SPEC-ARCH-01`).

Ces signatures transforment `SPEC-ARCH-01` à `SPEC-ARCH-11` et les ADR 001 à 012 en un inventaire fichier par fichier. Elles tranchent les points que la spec d'architecture renvoyait aux signatures : sous-dossiers de `server/src/domain/` (`SPEC-ARCH-02`), format des identifiants de fichiers (`SPEC-ARCH-10`), chemins exacts des règles ESLint d'architecture (`ADR-012` point 6).

**Le code n'existe pas encore.** Chaque signature décrit une cible ; aucune conformité n'est attestée tant que la suite d'architecture (`tests/arch/`, `CASE-ARCH-01` à `37`) n'a pas tourné sur du code réel.

### 1.1 Principes d'Ingénierie & Règles d'Or du Socle

1. **Double DAG sans cycle (`SPEC-ARCH-01`) :** `shared` ≺ (`web` ∥ `server`), et un ordre strict par dossier dans chaque workspace. `web` et `server` ne s'importent jamais.
2. **Métier pur et reproductible (`SPEC-ARCH-02`, `REQ-107`, `R-05`) :** tous les moteurs de décision sont dans `server/src/domain/`, sans I/O, sans horloge, sans aléatoire, sans IA, avec sortie tracée.
3. **Effets de bord confinés (`SPEC-ARCH-03`) :** `server/src/libs/` et `web/src/libs/` détiennent seuls les accès au système, au réseau, au stockage et à l'environnement. Ils ignorent les règles métier.
4. **Injection et Composition Root (`SPEC-ARCH-04`) :** les services dépendent des ports de `server/src/types/` ; seule la racine N6 du backend (`dependencies.ts`, `app.ts`, `index.ts`, `cli/`) et `web/src/app/` assemblent les dépendances.
5. **Configuration en trois rôles (`SPEC-ARCH-05`) :** `libs/` lit, `config/` décrit et valide (Zod, zéro I/O), un service de `services/` réunit les deux au démarrage, avec refus bloquant motivé.
6. **Tests déterministes (`ADR-011`) :** horloge injectée, sources simulées à deux niveaux (`msw`, `SourceSimulee`), vraie base PostGIS de test, un fichier de test par CASE.

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Synthèse des Micro-DAGs)

### 2.1 Positionnement dans le DAG Macro Global

```text
                        ┌──────────────────────────────────┐
                        │            shared/src/           │
                        │ constants ≺ schemas ≺ types ≺ utils │
                        └──────────┬─────────────┬─────────┘
                                   │             │
              ┌────────────────────▼───┐     ┌───▼────────────────────────────┐
              │        web/src/        │  ✗  │          server/src/           │
              │  React 19 · Vite       │◄───►│  Express 5 · Node.js           │
              │  N0 … N10              │     │  N0 … N6                       │
              └────────────┬───────────┘     └───────────────┬────────────────┘
                           │ build statique                  │ image Node
                    ┌──────▼──────┐   /api (proxy)    ┌──────▼──────┐
                    │    Nginx    │──────────────────►│  Express 5  │
                    └─────────────┘                   └──────┬──────┘
                                                             │
                                   ┌─────────────┬───────────┼────────────┐
                                   ▼             ▼           ▼            ▼
                              PostgreSQL /    Mailpit    Open-Meteo,   IA locale
                              PostGIS         (SMTP)     Météo-France  (profil optionnel)
```

> **Ordre topologique macro :** $\text{shared} \prec (\text{web} \parallel \text{server})$

### 2.2 Synthèse des Ordres Topologiques Intra-Couches (Micro-DAGs)

1. **`shared/src/` :** $\text{constants} \prec \text{schemas} \prec \text{types} \prec \text{utils}$ (40 fichiers).
2. **`server/src/` :** $\text{types} \prec \text{utils} \prec (\text{domain} \parallel \text{libs} \parallel \text{config}) \prec \text{services} \prec (\text{controllers} \parallel \text{middlewares}) \prec \text{routes} \prec \text{racine (N6)}$ (190 fichiers).
   - **`domain/` :** $(\text{geo} \parallel \text{rules}) \prec (\text{meteo} \parallel \text{referential} \parallel \text{auth} \parallel \text{admin} \parallel \text{gpx}) \prec \text{calc} \prec (\text{trail} \parallel \text{peche}) \prec (\text{explanation} \parallel \text{comp})$, chaque sous-domaine importé par son `index.ts`.
   - **`libs/` :** dossiers indépendants ; seuls `db/pg-pool` ≺ `db/*` et `sources/http-json` ≺ `sources/*.provider`.
   - **`services/` :** $\text{config} \prec (\text{auth} \parallel \text{referential}) \prec (\text{admin} \parallel \text{meteo}) \prec \text{calc} \prec (\text{trail} \parallel \text{peche}) \prec (\text{comp} \parallel \text{gpx})$.
   - **Racine N6 :** $\text{routes} \prec \text{dependencies} \prec \text{app} \prec \text{index}$ et $\text{dependencies} \prec \text{cli}$ (`cli/` n'importe pas `app.ts`).
3. **`web/src/` :** $(\text{constants} \parallel \text{types}) \prec \text{utils} \prec (\text{libs} \parallel \text{config}) \prec \text{services} \prec (\text{api} \parallel \text{stores}) \prec \text{hooks} \prec \text{components/ui} \prec \text{components/features} \prec \text{layouts} \prec \text{pages} \prec \text{app}$ (141 fichiers).
   - **`components/features/` :** $(\text{alerts} \parallel \text{meteo} \parallel \text{calc} \parallel \text{app-shell}) \prec (\text{trail} \parallel \text{peche}) \prec (\text{comp} \parallel \text{gpx})$ ; `auth/`, `profile/`, `admin/` n'importent que `ui/` et `alerts/`.

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Arborescence du Monorepo

```text
MeteoSport/
├── shared/src/                     # Contrats isomorphes (Zod)                       → signature-shared.md
│   ├── constants/ · schemas/ · types/ · utils/
├── server/
│   ├── src/
│   │   ├── types/ · utils/         # N0–N1 ports et utilitaires                       → signature-server-fondations.md
│   │   ├── domain/                 # N2 moteurs purs (12 sous-domaines)               → signature-server-domain.md
│   │   ├── libs/                   # N2 connecteurs I/O                               → signature-server-libs.md
│   │   ├── config/                 # N2 schémas et constantes                         → signature-server-config.md
│   │   ├── services/               # N3 cas d'usage                                   → signature-server-services.md
│   │   ├── controllers/ · middlewares/  # N4 exposition HTTP                          → signature-server-controllers.md
│   │   ├── routes/                 # N5 registre unique                               → signature-server-src.md
│   │   ├── cli/                    # N6 commandes de l'équipe                         → signature-server-src.md
│   │   └── dependencies.ts · app.ts · index.ts   # N6 Composition Root               → signature-server-src.md
│   ├── data/                       # Hors inventaire : découpage météo (GeoJSON), tables de règles (JSON), valeurs initiales, XSD GPX
│   └── migrations/                 # Hors inventaire : migrations de schéma
├── web/src/
│   ├── constants/ · types/ · utils/           # N0–N1                                 → signature-web-fondations.md
│   ├── libs/ · config/ · services/            # N2–N3                                 → signature-web-infra.md
│   ├── api/ · stores/ · hooks/                # N4–N5                                 → signature-web-etat.md
│   ├── components/ui/ · components/features/  # N6–N7                                 → signature-web-components.md
│   └── layouts/ · pages/ · app/               # N8–N10                                → signature-web-src.md
├── tests/ (par workspace) · e2e/              # Hors inventaire (ADR-011)
└── docker-compose.yml · Dockerfiles · nginx   # Hors inventaire (ADR-001)
```

### 3.2 Tableau de Synthèse par Workspace

| Workspace | Préfixes d'identifiant | Fichiers |
| :--- | :--- | ---: |
| `shared/src/` | `SHD-CST`, `SHD-SCH`, `SHD-TYP`, `SHD-UTL` | 40 |
| `server/src/` | `SRV-TYP`, `SRV-UTL`, `SRV-DOM`, `SRV-LIB`, `SRV-CFG`, `SRV-SVC`, `SRV-CTL`, `SRV-MDW`, `SRV-RTE`, `SRV-CLI`, `SRV-ROOT` | 190 |
| `web/src/` | `WEB-CST`, `WEB-TYP`, `WEB-UTL`, `WEB-LIB`, `WEB-CFG`, `WEB-SVC`, `WEB-API`, `WEB-STO`, `WEB-HK`, `WEB-UI`, `WEB-FT`, `WEB-LAY`, `WEB-PG`, `WEB-APP` | 141 |
| **Total** | | **371** |

**Convention d'identifiant (tranche `SPEC-ARCH-10`) :** `<WORKSPACE>-<COUCHE>-<nnn>`, numéroté par couche pour qu'un ajout dans une couche ne décale pas les autres. Le chemin d'un fichier est écrit depuis la racine du dépôt (`server/src/…`), ce qui le rend unique entre workspaces.

---

## 4. Spécifications Extérieures des Contrats & Rôles

### 4.1 Invariants du Système

- **Démonstration locale :** `docker compose up --build` démarre Nginx (frontend), l'API Express, PostgreSQL / PostGIS et Mailpit ; le service de test `db-test` (profil `test`) et le serveur d'IA (profil optionnel) ne démarrent pas par défaut (`ADR-001`, `ADR-009`, `ADR-011`).
- **Tout passe par un compte connecté (`R-16`) :** hors authentification et `GET /api/session`, toutes les routes exigent au moins le rôle `utilisateur` ; `/api/admin/…` exige `administrateur`.
- **Données personnelles :** jamais stockées dans le navigateur ; purge locale sur `401`, déconnexion et suppression (`ADR-006`) ; `Cache-Control: no-store` et `Clear-Site-Data` côté serveur (`ADR-004`).
- **Données externes datées :** les écrans ne lisent que le cache ; chaque valeur porte sa date ; une donnée périmée ou absente est signalée par secteur, jamais remplacée (`R-07`, `ADR-005`).
- **Reproductibilité :** les moteurs reçoivent l'instant, les paramètres et les tables en entrée ; même contexte, même résultat et même trace (`REQ-107`, `ADR-008`).

### 4.2 Chemins des Règles ESLint d'Architecture (`ADR-012` point 6)

| Règle | Portée retenue |
| :--- | :--- |
| Horloge unique | Tout `server/src/`, sauf `server/src/libs/clock/system-clock.lib.ts` |
| Module de calcul pur | Tout `server/src/domain/` |
| Frontières entre domaines | Entre sous-dossiers de `server/src/domain/` : import par `index.ts` et seulement vers un niveau inférieur. Les sous-dossiers de `services/` suivent l'ordre S0–S5 sans `index.ts`. |
| `no-console` (règle générale, `ADR-012` point 5) | Tout `shared/src/`, `server/src/` et `web/src/` |

### 4.3 Points Ouverts et Écarts à Trancher

| # | Sujet | Effet sur les signatures |
| :--- | :--- | :--- |
| A-01 | `ADR-003` rend les paramètres modifiables par l'administrateur, contre `SPEC-ARCH-05` et `SPEC-ADMIN-01` | Fichiers marqués « conditionnel » : `SRV-CTL-012`, `WEB-HK-018`, `WEB-FT-035`, `WEB-PG-017`, partie écriture de `SRV-SVC-003`, parties paramètres de `WEB-API-008`, `SHD-SCH-013`, `SRV-TYP-007` et la route `/api/admin/parametres`. À retirer si l'option B est retenue ; l'option B supprime aussi la lecture en base (`SRV-LIB-017` en entier, `SRV-CLI-002`) au profit d'une lecture de fichier, `SRV-SVC-003` gardant le contrôle de complétude au démarrage. |
| A-03 | Météo gratuite trop floue pour 40 zones | N'affecte pas l'inventaire ; fixe le nombre de zones de `weather-zones.config.ts` (`SRV-CFG-003`) et l'estimation d'appels de `SPEC-METEO-01`. |
| A-04 | Table d'alias sans utilité réelle | Champ conservé dans les dépôts de référentiels (`SRV-LIB-011`, `SRV-LIB-012`) et le contrôle d'import (`SRV-DOM-017`) ; logique reportée selon la décision sur `SPEC-REF-06`. |
| A-02 | Découpage par zone dans PostGIS ou en TypeScript | **Tranché** : `ADR-002` et `ADR-007` point 12 le placent tous deux dans `domain/`, en TypeScript, au démarrage. `SRV-DOM-010` est définitif ; PostGIS (`libs/`) garde la persistance, les contrôles d'import et le rattachement des spots. |
| A-05 | Réglages techniques modifiables par le client | Traité : `env.config.ts` (technique) séparé de `parameter-catalog.config.ts` (métier). |
| A-06 | Volume de travail avant le 09/12/2026 | 371 fichiers cibles ; l'option IA (`SRV-LIB-025`, partie IA de `SRV-SVC-026`) et l'écran de paramètres (A-01) sont les premiers candidats au report. |
| A-08 | Aucune source choisie pour les tracés, les points d'eau, le contour de l'île et les fonds de carte | N'affecte pas l'inventaire, mais bloque les fichiers d'import, le contrôle fin de position (`SHD-CST-007` n'a qu'une emprise rectangulaire) et le fond de carte de `trail-map.tsx`. |
| A-09 | Vigilance Météo-France en panne ⇒ aucun verdict favorable | Comportement voulu par `SPEC-CALC-06` cas limite 9 (verdict) et `SPEC-COMP-02` (comparateur) ; message d'indisponibilité : `SPEC-METEO-06`. À préparer pour la démonstration. |
| A-10 | Découpage par créneau horaire sans ADR porteur | **Tranché** : `ADR-008` et `ADR-007` point 13 confient le sous-découpage par créneau au moteur de calcul. Placé dans `SRV-DOM-013` ; les coupures dépendant de l'allure calculée dans `calc/` (D2), l'emplacement exact (`meteo/` D1 ou `calc/` D2) reste à vérifier au codage. |
| A-11 | Mot de passe refusé ⇒ `401` ⇒ purge | Règle posée (`signature-server-controllers.md` §1.1 et §4.1) : `401` seulement si la session est absente sur une route protégée ; connexion refusée ou blocage ⇒ `403`, mot de passe actuel refusé en session ⇒ `403`, entrée ou lien invalide ⇒ `400`, identifiant pris ⇒ `409`, toujours avec un message neutre. `ADR-004` est à compléter. |
| A-07 | Références erronées et points non reportés dans les ADR | Sans effet sur l'inventaire ; corrections propres aux ADR. |
| — | `ADR-011` et `ADR-012` nomment les dossiers `backend/`, `frontend/`, `e2e/` ; `SPEC-ARCH-01` les nomme `server/`, `web/`, `shared/` | Signatures alignées sur `SPEC-ARCH-01`. Les deux ADR sont à corriger (ou la spec) ; ils doivent aussi ajouter `shared/` à leurs projets (tsconfig, lint, tests). `e2e/` reste hors des trois workspaces. |
| — | `app.ts`, `dependencies.ts`, `cli/` et le suffixe `*.cli.ts` absents de `SPEC-ARCH-01` et `SPEC-ARCH-09` ; `SPEC-ARCH-04` AC-2 (`CASE-ARCH-14`) et `SPEC-ARCH-03` AC-1 (`CASE-ARCH-09`) font de `index.ts` l'unique Composition Root | Ajouts nécessaires pour `ADR-011` point 2 et les commandes d'équipe ; les trois specs et les deux CASE sont à étendre à la racine N6 (`index.ts`, `app.ts`, `dependencies.ts`, `cli/`). |
| — | `react-leaflet` utilisé dans `components/features/`, hors de `web/src/libs/` | Exception proposée à `SPEC-ARCH-03` (un composant JSX ne peut pas vivre dans `libs/`). |
| — | Types d'Express (`import type`) dans `server/src/types/http.types.ts` ; `express-session` dans `middlewares/` | Exceptions à la matrice de `SPEC-ARCH-01`, déclarées au §5. |
| — | Bibliothèque de routage du frontend, outil de migration du backend | Non tranchés ; `WEB-APP-001` et `SRV-LIB-007` / `SRV-CLI-001` en dépendent. |
| — | Gabarits `*.template.md` du dossier de signatures | Contiennent un bloc `SIGNATURE-INVENTORY` d'exemple : l'audit de `SPEC-ARCH-10` doit les exclure. |

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`shared/src/`** | `zod` | `web/`, `server/`, modules Node.js, API navigateur, environnement | `web/src/`, `server/src/` | `CASE-ARCH-01`, `CASE-ARCH-02`, `CASE-ARCH-06` |
| **`server/src/types/`** | `shared/` (`import type`) ; types d'Express (`import type`) dans `http.types.ts` seulement | Tout autre dossier de `server/src/`, code exécutable | Tout `server/src/` | `CASE-ARCH-04`, `CASE-ARCH-05` |
| **`server/src/utils/`** | `shared/`, `types/` | N2 à N6, I/O | N2 à N6 | `CASE-ARCH-04` |
| **`server/src/domain/`** | `shared/`, `types/`, `utils/` | `libs/`, `config/`, N3 à N6, I/O, horloge, aléatoire, IA | `services/`, racine N6 | `CASE-ARCH-04`, `CASE-ARCH-06..08` |
| **`server/src/libs/`** | `shared/`, `types/`, `utils/`, modules Node.js | `domain/`, `config/`, N3 à N6 | `services/`, racine N6 | `CASE-ARCH-09..11` |
| **`server/src/config/`** | `shared/`, `types/`, `utils/`, `zod` | `domain/`, `libs/`, N3 à N6, I/O, `process.env` | `services/`, racine N6 | `CASE-ARCH-04`, `CASE-ARCH-10` |
| **`server/src/services/`** | `shared/`, N0 à N2 | N4 à N6, I/O directe, `express` | N4, racine N6 | `CASE-ARCH-04`, `CASE-ARCH-13` |
| **`server/src/controllers/`, `middlewares/`** | `shared/`, `types/`, `utils/`, `services/`, `express` ; `express-session` (`middlewares/` seulement) | `domain/`, `libs/`, `config/`, N5, N6 | `routes/`, `app.ts` | `CASE-ARCH-04`, `CASE-ARCH-15` |
| **`server/src/routes/`** | `shared/`, `types/`, N4 | `domain/`, `libs/`, `config/`, `services/`, N6 | `app.ts` | `CASE-ARCH-04` |
| **Racine N6 du backend** | Tout `server/src/` | Modules Node.js d'I/O, `process.env` (global `process.on` permis) | `index.ts` et `cli/` : personne ; `app.ts` : `index.ts` et les tests ; `dependencies.ts` : `index.ts`, `cli/` et les tests | `CASE-ARCH-09`, `CASE-ARCH-14` |
| **`web/src/` N0–N1** | `shared/`, niveaux inférieurs | N2 à N10, JSX, I/O | N2 à N10 | `CASE-ARCH-03` |
| **`web/src/libs/` ∥ `config/` (N2)** | `shared/`, N0–N1 | L'autre dossier N2, N3 à N10, JSX | `services/` et au-delà, sauf `components/ui/` | `CASE-ARCH-03`, `CASE-ARCH-11`, `CASE-ARCH-12` |
| **`web/src/services/` (N3)** | `shared/`, N0–N2 | N4 à N10, JSX | N4, N5, N7 à N10 | `CASE-ARCH-03` |
| **`web/src/api/` ∥ `stores/` (N4)** | `shared/`, N0–N3 | L'autre dossier N4, N5 à N10, JSX | N5, N7 à N10 (jamais `components/ui/`) | `CASE-ARCH-03` |
| **`web/src/hooks/` (N5)** | `shared/`, N0–N4 | N6 à N10, JSX | N7 à N10 | `CASE-ARCH-03` |
| **`web/src/components/ui/` (N6)** | `shared/`, N0–N1, hooks natifs de React | N2 à N5, N7 à N10 | N7 à N10 | `CASE-ARCH-03` |
| **`web/src/components/features/` (N7)** | `shared/`, N0–N6, `react-leaflet` | N8 à N10 | N8 à N10 | `CASE-ARCH-03` |
| **`web/src/layouts/`, `pages/`, `app/` (N8–N10)** | `shared/`, niveaux inférieurs | Niveaux supérieurs ; une page n'importe pas une autre page | Niveaux supérieurs ; `app/` : personne | `CASE-ARCH-03` |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice Globale de Traçabilité

| Domaine / Règle | Implémentation Architecturale | Couverture Vitest | Statut |
| :--- | :--- | :---: | :---: |
| **ARCH** (`SPEC-ARCH-01..04`, `07..10`) | Ensemble des trois workspaces, ces signatures, harnais `tests/arch/` | `CASE-ARCH-01..15`, `CASE-ARCH-23..34` | **À VÉRIFIER** (code absent) |
| **ARCH** (`SPEC-ARCH-05`) | `server/src/config/`, `services/config/`, `libs/env/`, `web/src/config/` | `CASE-ARCH-16..19` | **À VÉRIFIER** |
| **ARCH** (`SPEC-ARCH-06`) | `web/src/libs/`, `services/`, `components/features/app-shell/`, `layouts/connectivity-layout.tsx` | `CASE-ARCH-20..22` | **À VÉRIFIER** |
| **ARCH** (`SPEC-ARCH-11`) | Racine N6 du backend, `libs/db/source-quota.repository.ts`, `docker-compose.yml` | `CASE-ARCH-35..37` | **À VÉRIFIER** |
| **AUTH** (`SPEC-AUTH-01..11`) | `server/src/services/auth/`, `domain/auth/`, `controllers/auth.controller.ts` et `me-*`, `middlewares/`, `web/src/components/features/auth/` et `profile/` | `CASE-AUTH-01..62` | **À VÉRIFIER** |
| **REF** (`SPEC-REF-01..06`) | `server/src/domain/referential/`, `services/referential/`, `libs/db/referential*.repository.ts`, `cli/import-referentials.cli.ts` | `CASE-REF-01..37` | **À VÉRIFIER** |
| **METEO** (`SPEC-METEO-01..06`) | `server/src/domain/meteo/`, `services/meteo/`, `libs/sources/`, `web/src/components/features/meteo/` | `CASE-METEO-01..34` | **À VÉRIFIER** |
| **TRAIL** (`SPEC-TRAIL-01..08`) | `server/src/domain/trail/`, `services/trail/`, `web/src/components/features/trail/`, pages trail | `CASE-TRAIL-01..60` | **À VÉRIFIER** |
| **CALC** (`SPEC-CALC-01..08`) | `server/src/domain/calc/`, `domain/rules/`, `domain/explanation/`, `services/calc/` | `CASE-CALC-01..39` | **À VÉRIFIER** |
| **GPX** (`SPEC-GPX-01..03`) | `server/src/domain/gpx/`, `services/gpx/`, `libs/gpx/`, `controllers/gpx.controller.ts` | `CASE-GPX-01..21` | **À VÉRIFIER** |
| **PECHE** (`SPEC-PECHE-01..03`) | `server/src/domain/peche/`, `services/peche/`, `web/src/components/features/peche/` | `CASE-PECHE-01..03` | **À VÉRIFIER** |
| **COMP** (`SPEC-COMP-01..03`) | `server/src/domain/comp/`, `services/comp/` | `CASE-COMP-01..03` | **À VÉRIFIER** |
| **ADMIN** (`SPEC-ADMIN-01..04`) | `server/src/domain/admin/`, `services/admin/`, `controllers/admin-*`, `web/src/components/features/admin/` et `alerts/` | `CASE-ADMIN-01..04` | **À VÉRIFIER** |
| **ADR-001…012** | Stack, persistance, paramétrage, sécurité, sources, PWA, graphe, moteurs, explications, GPX, tests, qualité statique | Voir chaque signature | **À VÉRIFIER** ; écarts au §4.3 |

### 6.2 Sceau Formel d'Attestation

Ce document propose l'architecture cible du monorepo MeteoSport : trois workspaces, un Double DAG sans cycle et **371 fichiers** identifiés de façon unique dans treize signatures de couche. Il ne vaut attestation de conformité qu'après :

1. validation collégiale de l'équipe et décision sur les points bloquants A-01 et A-08 (§4.3 ; A-02 est tranché) ;
2. exécution de la suite d'architecture sur le code réel (`CASE-ARCH-01` à `CASE-ARCH-37`), dont la réconciliation d'inventaire (`CASE-ARCH-32`) avec les tableaux des signatures de couche.

*Document proposé pour le socle MeteoSport, en attente de validation collégiale.*
