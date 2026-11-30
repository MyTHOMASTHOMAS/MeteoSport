# Signature de Domaine — `server/src/config/` (Backend N2 : Déclarations statiques et schémas de validation)

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Domaine :** `SERVER-CONFIG`  
**Couche DAG :** Étage 2C — N2 `config/` (parallèle à `domain/` et `libs/`)  
**Peut importer :** `shared/`, `server/src/types/`, `server/src/utils/`, `zod`  
**Peut être importé par :** `server/src/services/` et la racine N6 (`app.ts`, `dependencies.ts`, `index.ts`, `cli/`) uniquement  
**Référentiel :** [`signature.md`](./signature.md), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-03`, `SPEC-ARCH-05`), [`sources-meteo.md`](../../specs/sources-meteo.md) (`SPEC-METEO-01`, `SPEC-METEO-02`), [`ADR-003`](../adr/ADR-003-parametrage-externalise.md), [`ADR-004`](../adr/ADR-004-securite-auth-rgpd.md), [`ADR-005`](../adr/ADR-005-sources-gratuites-quotas-cache.md), [`ADR-007`](../adr/ADR-007-graphe-sentiers-import-routage.md), [`ADR-008`](../adr/ADR-008-moteurs-calcul-deterministes.md).

---

## 1. Contexte, Rôle & Principes Directeurs

`server/src/config/` **décrit** ce que le backend doit recevoir de l'extérieur, sans jamais le lire : schémas Zod des variables d'environnement, du catalogue de paramètres métier, du découpage météo, des fichiers d'import et des tables de règles, plus quelques constantes techniques figées. La lecture brute se fait dans `libs/`, la confrontation des deux dans le service de configuration de `services/` (`SPEC-ARCH-05`, trois rôles).

### 1.1 Principes d'Ingénierie & Règles d'Or

1. **Zéro I/O (`SPEC-ARCH-01` cas limite 1) :** aucun module Node.js, aucune lecture de `process.env`, aucun import de `libs/`.
2. **Aucune valeur métier en dur (`ADR-003` point 2) :** le catalogue déclare les clés, types, unités et bornes de validité des paramètres, jamais leur valeur. Les valeurs initiales vivent dans le script d'amorçage (seed), hors de `src/`.
3. **Technique et métier séparés :** les réglages techniques (base, SMTP, adresse de l'IA, clé Météo-France, chemins de fichiers, secret de session, indicateur de cookie sécurisé, niveau de journalisation) sont des variables d'environnement validées par `env.config.ts` ; les paramètres métier (`REQ-108`, `REQ-115`) sont validés par `parameter-catalog.config.ts`. Ce découpage répond au point A-05 de la revue de cohérence.
4. **Refus explicite :** chaque schéma produit un motif lisible (nom du champ, valeur attendue) que le service de configuration reprend dans le refus de démarrer (`SPEC-ARCH-05` AC-2).

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Micro)

### 2.1 Positionnement dans le DAG Macro

```text
       ┌──────────────────────────────────────────┐
       │  shared/  ·  server/src/types/  ·  utils/ │
       └──────────────────────▲───────────────────┘
                              │
   ┌──────────────────┐  ┌────┴─────────────┐  ┌──────────────────┐
   │     domain/      │ ✗│     config/      │✗ │      libs/       │
   └──────────────────┘  │ schémas Zod (N2) │  │ lecture brute    │
                         └────────▲─────────┘  └────────▲─────────┘
                                  └──────────┬──────────┘
                              ┌──────────────┴──────────────┐
                              │ services/config/ (N3)       │  confronte valeurs brutes et schémas
                              └─────────────────────────────┘
```

### 2.2 Micro-DAG Intra-Couche (Ordre Topologique Strict)

$$(\text{env} \parallel \text{parameter-catalog} \parallel \text{weather-zones} \parallel \text{referential-import} \parallel \text{rule-tables} \parallel \text{source-catalog} \parallel \text{security}) \prec \text{index}$$

Les sept fichiers de déclaration sont indépendants ; `index.ts` les réexporte pour le service de configuration.

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Schéma d'Arbre de Scène (`server/src/config/`)

```text
server/src/config/
├── env.config.ts                    # [SRV-CFG-001] Schéma des variables d'environnement techniques (dont secret de session, cookie sécurisé, journalisation)
├── parameter-catalog.config.ts      # [SRV-CFG-002] Catalogue et schéma des paramètres métier, contrôle de complétude
├── weather-zones.config.ts          # [SRV-CFG-003] Schéma GeoJSON du découpage météo
├── referential-import.config.ts     # [SRV-CFG-004] Schémas des fichiers d'import des référentiels
├── rule-tables.config.ts            # [SRV-CFG-005] Schéma des tables de règles (dont critères de sentier)
├── source-catalog.config.ts         # [SRV-CFG-006] Catalogue statique des sources externes
├── security.config.ts               # [SRV-CFG-007] Constantes de sécurité (Argon2id, options fixes du cookie, jetons, en-têtes)
└── index.ts                         # [SRV-CFG-008] Point d'entrée public de config/
```

### 3.2 Tableau Normalisé des Fichiers du Module

<!-- SIGNATURE-INVENTORY-START -->
| fileId | filepath | file description |
| :--- | :--- | :--- |
| SRV-CFG-001 | server/src/config/env.config.ts | Schéma Zod des variables d'environnement techniques : connexion à la base, port, serveur SMTP, adresse de l'IA locale, clé Météo-France, chemins des fichiers de données, origine de l'application, secret de session, indicateur de cookie sécurisé (HTTPS), niveau de journalisation. |
| SRV-CFG-002 | server/src/config/parameter-catalog.config.ts | Catalogue des paramètres métier (clé, domaine, type, unité, bornes, libellé) et schéma du jeu complet, avec le contrôle de complétude (toute clé du catalogue est présente dans le jeu lu) et les contrôles de cohérence (paliers de VMA croissants et sans trou, tolérances positives). Domaines de clés : `CALC`, `GPX`, `AUTH`, `METEO`, `TRAIL`, import et routage, IA, fonds de carte, quotas. |
| SRV-CFG-003 | server/src/config/weather-zones.config.ts | Schéma GeoJSON du découpage météo : identifiant stable, nom, type de zone, emprise, altitudes minimale et maximale éventuelles. |
| SRV-CFG-004 | server/src/config/referential-import.config.ts | Schémas des fichiers d'import : sentiers (`LineString` à altitude), jonctions, points d'eau, parcours pilotes, spots, retraits. |
| SRV-CFG-005 | server/src/config/rule-tables.config.ts | Schéma d'une table de règles : identifiant, version, référence publique, date de validation client ; lignes : donnée nommée, agrégation, opérateur de comparaison, seuil, résultat. Pour un critère de sentier : zone météo, période, sensibilité, statut de validation à la recette (même liste que `SRV-DOM-005`). |
| SRV-CFG-006 | server/src/config/source-catalog.config.ts | Catalogue statique des sources : producteur, données fournies, fréquence de mise à jour, quota publié et marge, attribution et conditions d'utilisation. |
| SRV-CFG-007 | server/src/config/security.config.ts | Constantes de sécurité : paramètres Argon2id de départ, nom et options fixes du cookie de session (`HttpOnly`, `SameSite=Lax`, `rolling`), taille des jetons, en-têtes `Clear-Site-Data` et `Cache-Control`. `maxAge` vient du paramètre de durée d'inactivité et `Secure` de l'indicateur de `env.config.ts` (`ADR-004`). |
| SRV-CFG-008 | server/src/config/index.ts | Point d'entrée public de `config/`, importé par le service de configuration. |
<!-- SIGNATURE-INVENTORY-END -->

---

## 4. Spécifications Extérieures des Contrats & Rôles

- **Où vivent les valeurs :** variables d'environnement (`.env`, non versionné ; `.env.example` versionné, `ADR-012` point 12) ; paramètres métier en base, amorcés par le seed (`ADR-003` option C) ; découpage météo en fichier GeoJSON versionné ; tables de règles en fichiers JSON versionnés. Les fichiers de données sont rangés hors de `src/` (`server/data/`), donc hors inventaire.
- **Point ouvert A-01 :** `ADR-003` stocke les paramètres en base et les rend modifiables par l'administrateur, alors que `SPEC-ARCH-05` les place dans des fichiers lus au démarrage. Le catalogue (`parameter-catalog.config.ts`) est le même dans les deux cas ; seule la source des valeurs change (dépôt `parameter.repository.ts` ou lecture de fichier).
- **Chevauchement des zones :** le schéma vérifie la forme de chaque zone ; le chevauchement (emprise **et** altitude) est un contrôle géométrique fait par `domain/meteo/zone-overlap.engine.ts`, appelé par le service de configuration (`SPEC-METEO-02` AC-3).
- **Contrôles d'import :** les schémas d'import vérifient la forme des fichiers ; les contrôles de cohérence de `SPEC-REF-04` sont faits par `domain/referential/import-check.engine.ts`.
- **Quotas :** `source-catalog.config.ts` porte les quotas **publiés** (constantes). Les plafonds appliqués, qui doivent pouvoir changer sans recompiler (`SPEC-ARCH-05` AC-4), sont des paramètres du catalogue.
- **Fonds de carte :** l'adresse des tuiles, l'attribution et le zoom maximal sont des paramètres (`ADR-006`), servis au frontend par la route des réglages publics.

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`config/`** | `shared/`, `types/`, `utils/`, `zod` | `domain/`, `libs/`, `services/`, N4 à N6, tout module Node.js, `process.env` | `services/` (service de configuration, chargement des tables de règles), racine N6 | `CASE-ARCH-04`, `CASE-ARCH-09`, `CASE-ARCH-10` |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice de Traçabilité

| ID Fichier | Specs couvertes | ADRs liés | CASEs associés |
| :--- | :--- | :--- | :--- |
| `SRV-CFG-001` | `SPEC-ARCH-05`, `SPEC-ARCH-11` | `ADR-003`, `ADR-004`, `ADR-012` | `CASE-ARCH-16`, `CASE-ARCH-17` |
| `SRV-CFG-002` | `SPEC-ARCH-05`, `REQ-108`, `REQ-115` | `ADR-003`, `ADR-004`, `ADR-005`, `ADR-006`, `ADR-007`, `ADR-009` | `CASE-ARCH-16`, `CASE-ARCH-17`, `CASE-ARCH-19` |
| `SRV-CFG-003` | `SPEC-METEO-02` | `ADR-003` | `CASE-ARCH-17`, `CASE-METEO-07..10` |
| `SRV-CFG-004` | `SPEC-REF-04` | `ADR-007` | `CASE-REF-14..24` |
| `SRV-CFG-005` | `SPEC-CALC-08`, `SPEC-REF-05`, `R-05` | `ADR-008` | `CASE-CALC-33..36` |
| `SRV-CFG-006` | `SPEC-METEO-01`, `REQ-113` | `ADR-005` | `CASE-METEO-01..06` |
| `SRV-CFG-007` | `SPEC-AUTH-02`, `SPEC-AUTH-04`, `REQ-114` | `ADR-004` | `CASE-AUTH-09..14`, `CASE-AUTH-20..26` |
| `SRV-CFG-008` | `SPEC-ARCH-05` | `ADR-003` | `CASE-ARCH-16` |

### 6.2 Sceau Formel d'Attestation

Ce document fixe l'inventaire cible des déclarations de configuration du backend : 8 fichiers (`SRV-CFG-001..008`). Le code n'existe pas encore. L'absence d'I/O et d'import de `libs/` (`CASE-ARCH-04`, `CASE-ARCH-10`) et le refus de démarrer sur configuration invalide (`CASE-ARCH-17`) seront vérifiés dès la création des fichiers.

*Document proposé pour la configuration du backend (`server/src/config/`), en attente de validation collégiale.*
