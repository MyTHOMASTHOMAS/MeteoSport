# Signature de Domaine — `web/src/constants/`, `types/` & `utils/` (Frontend N0–N1 : Fondations pures)

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Domaine :** `WEB-FONDATIONS`  
**Couche DAG :** Étage 2B — N0 `constants/` ∥ `types/`, N1 `utils/`  
**Peut importer :** `shared/` ; `utils/` → aussi `constants/`, `types/`  
**Peut être importé par :** toutes les couches de `web/src/`  
**Référentiel :** [`signature.md`](./signature.md), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-01` étage 2B, `SPEC-ARCH-06`), [`ADR-006`](../adr/ADR-006-frontend-pwa-cartographie.md).

---

## 1. Contexte, Rôle & Principes Directeurs

Les fondations du frontend regroupent ce que toutes les couches de `web/src/` partagent sans effet de bord : chemins des écrans, libellés en français, constantes de mise en page mobile-first, types propres à l'interface, et fonctions pures de présentation.

### 1.1 Principes d'Ingénierie & Règles d'Or

1. **Zéro JSX, zéro I/O (`SPEC-ARCH-01` AC-3) :** aucun composant, aucun accès à `fetch`, au stockage, à `import.meta.env` ou au DOM.
2. **Libellés centralisés :** les textes affichés qui ne viennent pas de l'API (écran hors connexion, service indisponible, libellés de verdict et d'état) sont dans `labels.constants.ts`, en français.
3. **Présentation seulement :** `utils/` met en forme ce que l'API a calculé ; il ne recalcule jamais un verdict, une fraîcheur ou un score.

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Micro)

### 2.1 Positionnement dans le DAG Macro

```text
       ┌───────────────────────────────┐
       │           shared/             │
       └───────────────▲───────────────┘
       ┌───────────────┴───────────────┐
       │ constants/ ∥ types/  (N0)     │
       └───────────────▲───────────────┘
       ┌───────────────┴───────────────┐
       │ utils/  (N1)                  │
       └───────────────▲───────────────┘
       ┌───────────────┴───────────────┐
       │ libs ∥ config (N2) → … → app (N10) │
       └───────────────────────────────┘
```

### 2.2 Micro-DAG Intra-Couche (Ordre Topologique Strict)

$$(\text{constants} \parallel \text{types}) \prec \text{utils}$$

`constants/` et `types/` ne s'importent pas mutuellement ; les fichiers de `utils/` sont indépendants entre eux.

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Schéma d'Arbre de Scène

```text
web/src/
├── constants/
│   ├── routes.constants.ts            # [WEB-CST-001] Chemins des écrans
│   ├── labels.constants.ts            # [WEB-CST-002] Libellés en français
│   ├── layout.constants.ts            # [WEB-CST-003] Points de rupture, zones tactiles, hauteur de carte
│   └── legal.constants.ts             # [WEB-CST-004] Texte des CGU et de la politique de confidentialité
├── types/
│   ├── view-state.types.ts            # [WEB-TYP-001] États d'un écran
│   ├── connectivity.types.ts          # [WEB-TYP-002] États de connectivité
│   ├── map.types.ts                   # [WEB-TYP-003] Fonds et couches de carte
│   └── http.types.ts                  # [WEB-TYP-004] Issues d'un appel à l'API
└── utils/
    ├── verdict-display.utils.ts       # [WEB-UTL-001] Libellé et ton d'un verdict
    ├── freshness-display.utils.ts     # [WEB-UTL-002] Message et date de fraîcheur
    ├── geojson-map.utils.ts           # [WEB-UTL-003] GeoJSON vers positions de carte
    └── form-errors.utils.ts           # [WEB-UTL-004] Erreurs de validation par champ
```

### 3.2 Tableau Normalisé des Fichiers du Module

<!-- SIGNATURE-INVENTORY-START -->
| fileId | filepath | file description |
| :--- | :--- | :--- |
| WEB-CST-001 | web/src/constants/routes.constants.ts | Chemins des écrans de l'application (connexion, recherche trail, page sentier, pêche, comparateur, profil, administration) et nom du paramètre d'URL portant le motif de redirection vers la connexion. |
| WEB-CST-002 | web/src/constants/labels.constants.ts | Libellés en français non fournis par l'API : écran hors connexion, service indisponible, verdicts, états de sentier, aide à l'installation, « session expirée ». |
| WEB-CST-003 | web/src/constants/layout.constants.ts | Points de rupture `min-width`, taille minimale des zones tactiles (44 px), hauteur fixe de la carte sur mobile. |
| WEB-CST-004 | web/src/constants/legal.constants.ts | Texte des CGU et de la politique de confidentialité, version en vigueur importée de `shared/` (`SPEC-AUTH-01` AC-9, AC-11). |
| WEB-TYP-001 | web/src/types/view-state.types.ts | États d'un écran : chargement, prêt, erreur métier avec message. |
| WEB-TYP-002 | web/src/types/connectivity.types.ts | États de connectivité : en ligne, hors connexion (`REQ-109`), service indisponible (`502` / `504`, ou délai dépassé). |
| WEB-TYP-003 | web/src/types/map.types.ts | Types des fonds de carte et des couches affichées (tracé, sentiers, points d'eau, spots). |
| WEB-TYP-004 | web/src/types/http.types.ts | Issues d'un appel à l'API : succès typé, fichier reçu (`Blob` et nom), refus avec `{ message }`, session absente, absence de réseau (échec de transport), service indisponible (`502` / `504` ou délai dépassé). |
| WEB-UTL-001 | web/src/utils/verdict-display.utils.ts | Correspondance entre un verdict et son libellé, son ton visuel et ses mentions (« verdict incomplet », « indicatif »). |
| WEB-UTL-002 | web/src/utils/freshness-display.utils.ts | Message d'indisponibilité par secteur et date de dernière donnée à afficher, d'après l'état renvoyé par l'API. |
| WEB-UTL-003 | web/src/utils/geojson-map.utils.ts | Conversion des géométries GeoJSON en positions de carte (altitude ignorée) et calcul de l'emprise d'un tracé. |
| WEB-UTL-004 | web/src/utils/form-errors.utils.ts | Conversion des erreurs de validation Zod en messages par champ de formulaire. |
<!-- SIGNATURE-INVENTORY-END -->

---

## 4. Spécifications Extérieures des Contrats & Rôles

- **Trois écrans d'erreur distincts (`ADR-006`) :** `connectivity.types.ts` sépare l'absence de réseau (écran `REQ-109`, échec de transport seul), le backend arrêté ou trop lent (`502` / `504` ou délai dépassé, « service indisponible ») et la panne d'une source externe, qui n'est pas un état de connectivité mais un message par secteur renvoyé par l'API (`SPEC-ARCH-06` cas limite 1).
- **Session absente :** l'issue « session absente » de `http.types.ts` correspond à un `401` ; elle déclenche la purge locale dans le client HTTP, puis la redirection vers la connexion avec le motif « session expirée » (chemin dans `WEB-CST-001`, libellé dans `WEB-CST-002` ; voir [`signature-web-infra.md`](./signature-web-infra.md)).
- **Arrondis :** les arrondis d'affichage viennent de `shared/src/utils/display-rounding.utils.ts`, pas de `web/src/utils/`, pour rester identiques à ceux décrits par les specs.

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`constants/`, `types/` (N0)** | `shared/` | Tout autre dossier de `web/src/`, JSX, I/O | N1 à N10 | `CASE-ARCH-03`, `CASE-ARCH-05` |
| **`utils/` (N1)** | `shared/`, N0 | N2 à N10, JSX, I/O, `import.meta.env` | N2 à N10 | `CASE-ARCH-03`, `CASE-ARCH-12` |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice de Traçabilité

| ID Fichier | Specs couvertes | ADRs liés | CASEs associés |
| :--- | :--- | :--- | :--- |
| `WEB-CST-001` | `SPEC-ARCH-06` | `ADR-006` | `CASE-ARCH-20` |
| `WEB-CST-002` | `SPEC-ARCH-06` AC-2, `REQ-109` | `ADR-006` | `CASE-ARCH-21` |
| `WEB-CST-003` | `SPEC-ARCH-06` AC-1, `REQ-101` | `ADR-006` | `CASE-ARCH-20` |
| `WEB-CST-004` | `SPEC-AUTH-01` AC-9, AC-11 | `ADR-004` | `CASE-AUTH-49`, `CASE-AUTH-51` |
| `WEB-TYP-001` | `SPEC-ARCH-01` AC-5 | `ADR-001` | `CASE-ARCH-05` |
| `WEB-TYP-002` | `SPEC-ARCH-06` AC-2 | `ADR-006` | `CASE-ARCH-21` |
| `WEB-TYP-003` | `SPEC-ARCH-06` | `ADR-006` | `CASE-ARCH-05` |
| `WEB-TYP-004` | `SPEC-ARCH-04`, `SPEC-ARCH-06` | `ADR-006` | `CASE-ARCH-15`, `CASE-ARCH-21` |
| `WEB-UTL-001` | `SPEC-CALC-06` | `ADR-008` | `CASE-CALC-21..27` |
| `WEB-UTL-002` | `SPEC-METEO-06`, `REQ-104` | `ADR-005` | `CASE-METEO-25..31` |
| `WEB-UTL-003` | `SPEC-TRAIL-02` | `ADR-006` | `CASE-TRAIL-06..10` |
| `WEB-UTL-004` | `SPEC-ARCH-08` | `ADR-001` | `CASE-ARCH-28` |

### 6.2 Sceau Formel d'Attestation

Ce document fixe l'inventaire cible des fondations du frontend : 12 fichiers (`WEB-CST-001..004`, `WEB-TYP-001..004`, `WEB-UTL-001..004`). Le code n'existe pas encore. L'absence de JSX et d'I/O (`CASE-ARCH-03`, `CASE-ARCH-12`) sera vérifiée dès la création des fichiers.

*Document proposé pour les fondations du frontend (`web/src/constants/`, `types/`, `utils/`), en attente de validation collégiale.*
