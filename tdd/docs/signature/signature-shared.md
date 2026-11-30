# Signature de Domaine — `shared/src/` (Workspace partagé : Contrats isomorphes)

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Domaine :** `SHARED`  
**Couche DAG :** Étage 1 (macro) `shared` ; Étage 2A (micro) `constants` ≺ `schemas` ≺ `types` ≺ `utils`  
**Peut importer :** `zod` et la bibliothèque standard ECMAScript uniquement  
**Peut être importé par :** `web/src/` (toutes couches), `server/src/` (toutes couches)  
**Référentiel :** [`signature.md`](./signature.md), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-01` étage 2A, `SPEC-ARCH-02`, `SPEC-ARCH-08`), [`ADR-001`](../adr/ADR-001-architecture-stack-locale.md), [`ADR-008`](../adr/ADR-008-moteurs-calcul-deterministes.md), [`ADR-012`](../adr/ADR-012-controle-qualite-statique.md).

---

## 1. Contexte, Rôle & Principes Directeurs

`shared/src/` est le seul code importé à la fois par l'instance frontend (`web`) et l'instance backend (`server`). Il porte les **contrats de l'API** : valeurs métier figées, schémas Zod qui valident chaque échange HTTP, types dérivés de ces schémas, et quelques fonctions pures utiles des deux côtés.

Un schéma Zod de `shared/src/schemas/` est la source unique de vérité d'un contrat : le backend l'utilise pour valider une requête entrante, le frontend pour valider la réponse reçue (`SPEC-ARCH-08`, `unknown` → schéma).

### 1.1 Principes d'Ingénierie & Règles d'Or

1. **Zéro I/O, zéro environnement (`SPEC-ARCH-01` AC-2, `SPEC-ARCH-02` AC-1) :** aucun module Node.js, aucune API navigateur (`window`, `fetch`, `localStorage`), aucune lecture de `process.env` ni de `import.meta.env`.
2. **Zéro horloge implicite :** `Date.now()`, `new Date()` sans argument et `Math.random()` sont interdits. Une fonction qui a besoin de l'instant courant le reçoit en paramètre.
3. **Schémas, source de vérité :** un type de `types/` est toujours un `z.infer<typeof …>` importé par `import type`. Aucun type d'échange n'est écrit à la main en parallèle d'un schéma.
4. **Pas de logique métier :** les règles de calcul (verdict, routage, scoring) restent dans `server/src/domain/`. `shared/` ne fait que décrire et valider des formes de données.
5. **Pas de donnée personnelle dans les constantes :** les constantes ne contiennent que des énumérations et des bornes techniques. Les valeurs métier réglables (paliers de VMA, seuils, âges maximaux) sont des paramètres (`SPEC-ARCH-05`), jamais des constantes de `shared/`.

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Micro)

### 2.1 Positionnement dans le DAG Macro

```text
                   ┌──────────────────────────────┐
                   │         shared/src/          │  Étage 1 : racine du monorepo
                   │   isomorphe, zéro I/O, Zod   │  (n'importe ni web ni server)
                   └──────┬────────────────┬──────┘
                          │                │
                          ▼                ▼
               ┌──────────────────┐  ┌──────────────────┐
               │     web/src/     │  │   server/src/    │
               │ (React 19, Vite) │  │ (Express 5, Node)│
               └──────────────────┘  └──────────────────┘
                     web ↮ server : aucun import mutuel
```

### 2.2 Micro-DAG Intra-Couche (Ordre Topologique Strict)

$$\text{constants} \prec \text{schemas} \prec \text{types} \prec \text{utils}$$

```text
  ┌──────────────┐
  │  constants/  │  N0 : énumérations figées (`as const`), bornes techniques, chemins d'API
  └──────┬───────┘
         ▼
  ┌──────────────┐
  │   schemas/   │  N1 : schémas Zod des contrats (z.enum sur les constantes)
  └──────┬───────┘
         ▼ (import type uniquement)
  ┌──────────────┐
  │    types/    │  N2 : types dérivés (z.infer), effacés à la compilation
  └──────┬───────┘
         ▼
  ┌──────────────┐
  │    utils/    │  N3 : fonctions pures isomorphes (dates, arrondis, distance, parsing)
  └──────────────┘
```

> **Garantie d'acyclicité :** chaque fichier de `types/` reflète exactement un fichier de `schemas/` (même nom de base). Au sein d'un même dossier, les schémas peuvent s'importer entre eux (`common.schema.ts` est importé par les autres) mais jamais en boucle : `common.schema.ts` n'importe aucun autre schéma.

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Schéma d'Arbre de Scène (`shared/src/`)

```text
shared/src/
├── constants/
│   ├── verdict.constants.ts            # [SHD-CST-001] Niveaux de verdict et issues d'une règle
│   ├── sport.constants.ts              # [SHD-CST-002] Sports du classement et activités du comparateur
│   ├── role.constants.ts               # [SHD-CST-003] Rôles, niveaux d'accès des routes, version des CGU
│   ├── trail.constants.ts              # [SHD-CST-004] États de sentier, types de trajet, modes de recherche
│   ├── weather.constants.ts            # [SHD-CST-005] Types de données, types de zone, états de fraîcheur, vigilances
│   ├── fishing.constants.ts            # [SHD-CST-006] Critères de pêche et tendances de marée
│   ├── territory.constants.ts          # [SHD-CST-007] Fuseau horaire et emprise de La Réunion
│   └── api-paths.constants.ts          # [SHD-CST-008] Chemins de l'API partagés front/back
├── schemas/
│   ├── common.schema.ts                # [SHD-SCH-001] Identifiants, dates, géométries 3D, erreur { message }, fraîcheur
│   ├── auth.schema.ts                  # [SHD-SCH-002] Inscription, connexion, état de session, réinitialisation, mot de passe, suppression
│   ├── profile.schema.ts               # [SHD-SCH-003] Profil facultatif, classement des sports, consentement
│   ├── account-export.schema.ts        # [SHD-SCH-004] Format JSON de l'export RGPD
│   ├── trail-search.schema.ts          # [SHD-SCH-005] Critères de recherche trail, ajustement, filtres du trajet conseillé
│   ├── itinerary.schema.ts             # [SHD-SCH-006] Itinéraire avec ses résultats et alertes, tronçons, passages, contraintes, trajet conseillé
│   ├── assessment.schema.ts            # [SHD-SCH-007] Temps, quantités, équipement, points d'eau, verdict, explication
│   ├── weather.schema.ts               # [SHD-SCH-008] Prévisions 3 jours, météo au passage, vigilances, indisponibilités
│   ├── fishing.schema.ts               # [SHD-SCH-009] Demande et recommandation pêche, prévisions d'un spot
│   ├── comparator.schema.ts            # [SHD-SCH-010] Demande et résultat du comparateur
│   ├── gpx.schema.ts                   # [SHD-SCH-011] Validation du tracé, issue de la validation, état du tracé validé
│   ├── referential.schema.ts           # [SHD-SCH-012] Pages sentier et spot, alertes affichées, invitation littoral
│   ├── admin.schema.ts                 # [SHD-SCH-013] Forçage d'état, alertes, lecture et modification de paramètre
│   └── public-settings.schema.ts       # [SHD-SCH-014] Réglages publics servis au frontend (fonds de carte, mentions)
├── types/
│   ├── common.types.ts                 # [SHD-TYP-001] Types dérivés de common.schema
│   ├── auth.types.ts                   # [SHD-TYP-002] Types dérivés de auth.schema
│   ├── profile.types.ts                # [SHD-TYP-003] Types dérivés de profile.schema
│   ├── account-export.types.ts         # [SHD-TYP-004] Types dérivés de account-export.schema
│   ├── trail-search.types.ts           # [SHD-TYP-005] Types dérivés de trail-search.schema
│   ├── itinerary.types.ts              # [SHD-TYP-006] Types dérivés de itinerary.schema
│   ├── assessment.types.ts             # [SHD-TYP-007] Types dérivés de assessment.schema
│   ├── weather.types.ts                # [SHD-TYP-008] Types dérivés de weather.schema
│   ├── fishing.types.ts                # [SHD-TYP-009] Types dérivés de fishing.schema
│   ├── comparator.types.ts             # [SHD-TYP-010] Types dérivés de comparator.schema
│   ├── gpx.types.ts                    # [SHD-TYP-011] Types dérivés de gpx.schema
│   ├── referential.types.ts            # [SHD-TYP-012] Types dérivés de referential.schema
│   ├── admin.types.ts                  # [SHD-TYP-013] Types dérivés de admin.schema
│   └── public-settings.types.ts        # [SHD-TYP-014] Types dérivés de public-settings.schema
└── utils/
    ├── datetime.utils.ts               # [SHD-UTL-001] Fuseau de La Réunion, test « jour même », durées
    ├── display-rounding.utils.ts       # [SHD-UTL-002] Arrondis d'affichage (temps, quantités)
    ├── geo-distance.utils.ts           # [SHD-UTL-003] Distance géodésique entre deux points
    └── schema-parse.utils.ts           # [SHD-UTL-004] Validation d'une valeur inconnue sans exception
```

### 3.2 Tableau Normalisé des Fichiers du Module

<!-- SIGNATURE-INVENTORY-START -->
| fileId | filepath | file description |
| :--- | :--- | :--- |
| SHD-CST-001 | shared/src/constants/verdict.constants.ts | Niveaux de verdict (`favorable`, `defavorable`, `a_risque`) et issues d'une règle (`declenchee`, `non_declenchee`, `non_evaluable`). |
| SHD-CST-002 | shared/src/constants/sport.constants.ts | Sports du classement des favoris et activités comparées (`trail`, `peche`). |
| SHD-CST-003 | shared/src/constants/role.constants.ts | Rôles de compte (`utilisateur`, `administrateur`), niveaux d'accès des routes (`public`, `utilisateur`, `administrateur`) et version en vigueur des CGU et de la politique de confidentialité. |
| SHD-CST-004 | shared/src/constants/trail.constants.ts | États d'un sentier, types de trajet (choisi, conseillé, parcours proche), aller simple / aller-retour, sens de passage, modes de recherche, contraintes bloquantes. |
| SHD-CST-005 | shared/src/constants/weather.constants.ts | Types de données externes, types de zone météo, états de fraîcheur, niveaux de vigilance, horizon de 3 jours. |
| SHD-CST-006 | shared/src/constants/fishing.constants.ts | Critères de pêche (vent, houle, marée, solunaire, pluie, clarté) et tendances de marée. |
| SHD-CST-007 | shared/src/constants/territory.constants.ts | Fuseau horaire `Indian/Reunion` et emprise rectangulaire de La Réunion. |
| SHD-CST-008 | shared/src/constants/api-paths.constants.ts | Chemins de l'API partagés entre les appels du frontend et le registre des routes du backend. |
| SHD-SCH-001 | shared/src/schemas/common.schema.ts | Schémas communs : identifiants, dates ISO, géométries GeoJSON à altitude, corps d'erreur `{ message }`, date de donnée et sa nature (producteur ou réception). |
| SHD-SCH-002 | shared/src/schemas/auth.schema.ts | Schémas d'inscription (attestation d'âge (booléenne), acceptation des CGU avec leur version, consentement, classement des sports), de connexion, de réinitialisation, de changement du mot de passe et de confirmation de suppression du compte (mot de passe) ; schéma de l'état de session (connecté oui / non, identifiant neutre, rôles ; session absente ⇒ rôles vides), réponse de `GET /api/session` et de la connexion. |
| SHD-SCH-003 | shared/src/schemas/profile.schema.ts | Schémas du profil facultatif (âge, poids, taille, VMA et bornes plausibles), du classement des sports favoris et du consentement. |
| SHD-SCH-004 | shared/src/schemas/account-export.schema.ts | Schéma du fichier JSON d'export des données personnelles. |
| SHD-SCH-005 | shared/src/schemas/trail-search.schema.ts | Schémas des critères de recherche trail (départ/arrivée, heure, aller-retour, dénivelé, difficulté), de la suggestion par distance ou niveau, de l'ajustement d'un trajet et des filtres du trajet conseillé. |
| SHD-SCH-006 | shared/src/schemas/itinerary.schema.ts | Schéma d'un itinéraire : sentiers, tronçons, passages aller et retour, état et cotation, difficulté, contraintes bloquantes, parcours proche, trajet conseillé. L'itinéraire embarque ses résultats de calcul (`SHD-SCH-007`) et les alertes en cours de ses sentiers. |
| SHD-SCH-007 | shared/src/schemas/assessment.schema.ts | Schéma des résultats de calcul : temps et heures de passage, eau et nourriture, équipement, points d'eau, verdict, critères en cause, explication. |
| SHD-SCH-008 | shared/src/schemas/weather.schema.ts | Schémas des prévisions par zone et par heure sur 3 jours, de la météo à l'heure de passage, des vigilances et des messages d'indisponibilité par secteur. |
| SHD-SCH-009 | shared/src/schemas/fishing.schema.ts | Schémas de la demande pêche (créneau, départ), de la recommandation de spots et des prévisions d'un spot. |
| SHD-SCH-010 | shared/src/schemas/comparator.schema.ts | Schémas de la demande et du résultat du comparateur trail / pêche. |
| SHD-SCH-011 | shared/src/schemas/gpx.schema.ts | Schémas de la demande de validation du tracé (avec confirmation explicite), de l'issue de la validation (validé ; confirmation requise avec rappel des alertes et du verdict ; refusé avec recalcul du trajet), état « inconnu » compris, et de l'état du tracé validé. |
| SHD-SCH-012 | shared/src/schemas/referential.schema.ts | Schémas des pages sentier et spot, des points d'eau, des alertes affichées et de l'invitation réglementaire du littoral. |
| SHD-SCH-013 | shared/src/schemas/admin.schema.ts | Schémas d'administration : forçage de l'état d'un sentier, alertes, lecture des paramètres (conditionnel A-01) et modification d'un paramètre avec motif. |
| SHD-SCH-014 | shared/src/schemas/public-settings.schema.ts | Schéma des réglages publics lus par le frontend : fonds de carte (adresse des tuiles, attribution, zoom maximal) et mentions des sources. |
| SHD-TYP-001 | shared/src/types/common.types.ts | Types dérivés de `common.schema.ts`. |
| SHD-TYP-002 | shared/src/types/auth.types.ts | Types dérivés de `auth.schema.ts`. |
| SHD-TYP-003 | shared/src/types/profile.types.ts | Types dérivés de `profile.schema.ts`. |
| SHD-TYP-004 | shared/src/types/account-export.types.ts | Types dérivés de `account-export.schema.ts`. |
| SHD-TYP-005 | shared/src/types/trail-search.types.ts | Types dérivés de `trail-search.schema.ts`. |
| SHD-TYP-006 | shared/src/types/itinerary.types.ts | Types dérivés de `itinerary.schema.ts`. |
| SHD-TYP-007 | shared/src/types/assessment.types.ts | Types dérivés de `assessment.schema.ts`. |
| SHD-TYP-008 | shared/src/types/weather.types.ts | Types dérivés de `weather.schema.ts`. |
| SHD-TYP-009 | shared/src/types/fishing.types.ts | Types dérivés de `fishing.schema.ts`. |
| SHD-TYP-010 | shared/src/types/comparator.types.ts | Types dérivés de `comparator.schema.ts`. |
| SHD-TYP-011 | shared/src/types/gpx.types.ts | Types dérivés de `gpx.schema.ts`. |
| SHD-TYP-012 | shared/src/types/referential.types.ts | Types dérivés de `referential.schema.ts`. |
| SHD-TYP-013 | shared/src/types/admin.types.ts | Types dérivés de `admin.schema.ts`. |
| SHD-TYP-014 | shared/src/types/public-settings.types.ts | Types dérivés de `public-settings.schema.ts`. |
| SHD-UTL-001 | shared/src/utils/datetime.utils.ts | Conversions explicites vers le fuseau de La Réunion, test « même jour » (`R-18`), ajout de durées ; aucune lecture d'horloge. |
| SHD-UTL-002 | shared/src/utils/display-rounding.utils.ts | Arrondis d'affichage : temps au multiple de 5 minutes, eau au quart de litre supérieur, énergie à la centaine de kcal supérieure (`SPEC-CALC-01`, `SPEC-CALC-03`). |
| SHD-UTL-003 | shared/src/utils/geo-distance.utils.ts | Distance géodésique entre deux points WGS 84. |
| SHD-UTL-004 | shared/src/utils/schema-parse.utils.ts | Validation d'une valeur `unknown` par un schéma Zod, renvoyant un résultat typé (succès ou motif) sans exception. |
<!-- SIGNATURE-INVENTORY-END -->

---

## 4. Spécifications Extérieures des Contrats & Rôles

- **Énumérations en `as const` :** les valeurs figées sont des tableaux `as const` dans `constants/`, réutilisés par `z.enum(...)`. Pas de `enum` ni de `const enum` TypeScript (`SPEC-ARCH-01` cas limite 7).
- **Corps d'erreur unique :** `common.schema.ts` déclare le corps `{ message }` renvoyé par toutes les erreurs de l'API (`SPEC-ARCH-04` AC-3). Le frontend le valide avant d'afficher le message.
- **Date de donnée :** toute valeur externe exposée par l'API (prévision, vigilance, donnée marine, état d'un sentier) est accompagnée de sa date et de la nature de cette date : mise à jour par le producteur, ou réception présentée comme telle (`SPEC-METEO-06` cas limite 6, `REQ-104`).
- **Verdict incomplet :** `assessment.schema.ts` porte la mention « verdict incomplet » et la mention « indicatif, sentier non calibré » comme champs explicites, pour que le frontend ne les déduise pas lui-même (`ADR-008` point 7).
- **Valeurs non arrondies :** l'API renvoie les temps et quantités sans arrondi ; seul `display-rounding.utils.ts` arrondit, à l'affichage (`ADR-008` point 4, `SPEC-CALC-08`).
- **Export RGPD :** `account-export.schema.ts` fixe le format JSON retenu par `ADR-004`. Il ne contient ni haché du mot de passe ni jeton (`ADR-011` point 20).
- **Paramètres (conditionnel) :** le schéma de modification d'un paramètre dans `admin.schema.ts` n'a de sens que si l'option C d'`ADR-003` (paramètres modifiés par l'administrateur) est confirmée. Voir le point ouvert A-01 dans [`signature.md`](./signature.md).
- **Emprise de La Réunion :** `territory.constants.ts` ne contient qu'un rectangle englobant, suffisant pour rejeter une saisie absurde. Le contrôle fin de position à l'import (`SPEC-REF-04`) dépend du contour de l'île, dont la source n'est pas encore choisie (voir points ouverts).

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`shared/src/` (global)** | `zod`, bibliothèque standard ECMAScript | `web/`, `server/`, tout module Node.js, toute API DOM/navigateur, `process.env`, `import.meta.env` | `web/src/`, `server/src/` | `CASE-ARCH-01`, `CASE-ARCH-02`, `CASE-ARCH-06` |
| **`constants/` (N0)** | *(aucun import interne)* | `schemas/`, `types/`, `utils/` | `schemas/`, `types/`, `utils/`, `web`, `server` | `CASE-ARCH-02` |
| **`schemas/` (N1)** | `constants/`, `zod`, autres schémas sans cycle | `types/`, `utils/` | `types/` (`import type`), `utils/`, `web`, `server` | `CASE-ARCH-02` |
| **`types/` (N2)** | `constants/`, `schemas/` par `import type` uniquement, `zod` par `import type` uniquement (`z.infer`) | `utils/`, tout import de valeur, tout code exécutable | `utils/`, `web`, `server` | `CASE-ARCH-05` |
| **`utils/` (N3)** | `constants/`, `schemas/`, `types/` | Tout état global mutable, `Date.now()`, `new Date()` sans argument, `Math.random()`, toute I/O | `web`, `server` | `CASE-ARCH-06`, `CASE-ARCH-27` |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice de Traçabilité

| ID Fichier | Specs couvertes | ADRs liés | CASEs associés |
| :--- | :--- | :--- | :--- |
| `SHD-CST-001` | `SPEC-CALC-06`, `R-19` | `ADR-008` | `CASE-CALC-21..27`, `CASE-CALC-39` |
| `SHD-CST-002` | `SPEC-AUTH-07`, `SPEC-COMP-03` | — | `CASE-AUTH-37`, `CASE-AUTH-38`, `CASE-COMP-03` |
| `SHD-CST-003` | `SPEC-AUTH-01`, `SPEC-AUTH-08`, `SPEC-ADMIN-01` | `ADR-004`, `ADR-011` | `CASE-AUTH-39`, `CASE-AUTH-40`, `CASE-AUTH-49`, `CASE-AUTH-51`, `CASE-ADMIN-01` |
| `SHD-CST-004` | `SPEC-TRAIL-01..07` | `ADR-007` | `CASE-TRAIL-01..05`, `CASE-TRAIL-11..13` |
| `SHD-CST-005` | `SPEC-METEO-02`, `SPEC-METEO-03`, `SPEC-METEO-06` | `ADR-003`, `ADR-005` | `CASE-METEO-07..10`, `CASE-METEO-25..31` |
| `SHD-CST-006` | `SPEC-PECHE-02` | `ADR-005`, `ADR-008` | `CASE-PECHE-02` |
| `SHD-CST-007` | `SPEC-REF-04`, `R-18`, contrainte 4 | `ADR-007` | `CASE-TRAIL-03`, `CASE-REF-14..24` |
| `SHD-CST-008` | `SPEC-ARCH-01` | `ADR-004`, `ADR-011` | `CASE-ARCH-01` |
| `SHD-SCH-001` | `SPEC-ARCH-04`, `SPEC-ARCH-08`, `SPEC-METEO-06` | `ADR-001`, `ADR-005` | `CASE-ARCH-15`, `CASE-ARCH-28` |
| `SHD-SCH-002` | `SPEC-AUTH-01..04`, `SPEC-AUTH-10`, `SPEC-AUTH-11` | `ADR-004` | `CASE-AUTH-01..26`, `CASE-AUTH-47`, `CASE-AUTH-55..59` |
| `SHD-SCH-003` | `SPEC-AUTH-05..07` | `ADR-004` | `CASE-AUTH-27..38` |
| `SHD-SCH-004` | `SPEC-AUTH-09` | `ADR-004` | `CASE-AUTH-41..44` |
| `SHD-SCH-005` | `SPEC-TRAIL-01`, `SPEC-TRAIL-02`, `SPEC-TRAIL-04` | `ADR-007` | `CASE-TRAIL-01..05`, `CASE-TRAIL-14..17` |
| `SHD-SCH-006` | `SPEC-TRAIL-02..07` | `ADR-007` | `CASE-TRAIL-06..13`, `CASE-TRAIL-26..32` |
| `SHD-SCH-007` | `SPEC-CALC-01..07` | `ADR-008`, `ADR-009` | `CASE-CALC-01..32` |
| `SHD-SCH-008` | `SPEC-METEO-03`, `SPEC-METEO-04`, `SPEC-METEO-06` | `ADR-005` | `CASE-METEO-11..18`, `CASE-METEO-25..31` |
| `SHD-SCH-009` | `SPEC-PECHE-01..03` | `ADR-005`, `ADR-008` | `CASE-PECHE-01..03` |
| `SHD-SCH-010` | `SPEC-COMP-01..03` | `ADR-008` | `CASE-COMP-01..03` |
| `SHD-SCH-011` | `SPEC-GPX-01` | `ADR-010` | `CASE-GPX-01..06` |
| `SHD-SCH-012` | `SPEC-TRAIL-08`, `SPEC-ADMIN-04`, `SPEC-PECHE-03` | `ADR-002` | `CASE-TRAIL-46..49`, `CASE-ADMIN-04` |
| `SHD-SCH-013` | `SPEC-ADMIN-02`, `SPEC-ADMIN-03` | `ADR-003`, `ADR-004` | `CASE-ADMIN-02..04` |
| `SHD-SCH-014` | `SPEC-ARCH-06`, `SPEC-METEO-01` | `ADR-005`, `ADR-006` | `CASE-METEO-01..06` |
| `SHD-TYP-001..014` | `SPEC-ARCH-01` AC-5 | `ADR-001` | `CASE-ARCH-05` |
| `SHD-UTL-001` | `R-18`, `SPEC-TRAIL-01` | `ADR-011` (fuseau) | `CASE-TRAIL-03` |
| `SHD-UTL-002` | `SPEC-CALC-01`, `SPEC-CALC-03`, `SPEC-CALC-08` | `ADR-008` | `CASE-CALC-33..36` |
| `SHD-UTL-003` | `SPEC-PECHE-02`, `SPEC-CALC-05` | `ADR-007` | `CASE-CALC-18..20` |
| `SHD-UTL-004` | `SPEC-ARCH-08` | `ADR-012` | `CASE-ARCH-26`, `CASE-ARCH-28` |

### 6.2 Sceau Formel d'Attestation

Ce document fixe l'inventaire cible du workspace `shared/src/` : 40 fichiers (`SHD-CST-001..008`, `SHD-SCH-001..014`, `SHD-TYP-001..014`, `SHD-UTL-001..004`). Le code n'existe pas encore : la conformité (absence d'I/O, ordre `constants ≺ schemas ≺ types ≺ utils`, `import type` dans `types/`) sera vérifiée par la suite d'architecture (`CASE-ARCH-01`, `02`, `05`, `06`) et la réconciliation d'inventaire (`CASE-ARCH-32`) dès la création des fichiers.

*Document proposé pour le workspace partagé (`shared/src/`), en attente de validation collégiale.*
