# Signature de Domaine — `server/src/types/` & `server/src/utils/` (Backend N0–N1 : Ports & Utilitaires purs)

**Date de signature :** 30/11/2026  
**Statut :** proposé — à valider collégialement (TiBenoit, MaxLaMenace, Ivan)  
**Auteur :** MaxLaMenace  
**Projet :** MeteoSport  
**Domaine :** `SERVER-FONDATIONS`  
**Couche DAG :** Étage 2C — N0 `types/`, N1 `utils/`  
**Peut importer :** `shared/` ; `types/` → `shared/` seulement (types d'Express par `import type` dans `http.types.ts` uniquement) ; `utils/` → `shared/`, `types/`  
**Peut être importé par :** toutes les couches de `server/src/`  
**Référentiel :** [`signature.md`](./signature.md), [`architecture.md`](../../specs/architecture.md) (`SPEC-ARCH-01` étage 2C, `SPEC-ARCH-04`), [`ADR-004`](../adr/ADR-004-securite-auth-rgpd.md), [`ADR-005`](../adr/ADR-005-sources-gratuites-quotas-cache.md), [`ADR-008`](../adr/ADR-008-moteurs-calcul-deterministes.md), [`ADR-011`](../adr/ADR-011-strategie-tests-tdd.md).

---

## 1. Contexte, Rôle & Principes Directeurs

`server/src/types/` déclare les **ports** du backend : les interfaces que les services consomment et que les connecteurs de `libs/` implémentent (base de données, sources externes, courriel, hachage, IA, horloge, journaliseur). C'est ce découplage qui permet aux tests de remplacer chaque dépendance par un double, sans appel réseau (`SPEC-ARCH-04` AC-1, `ADR-011` point 2).

`server/src/utils/` regroupe les quelques fonctions pures réservées au serveur et utiles à plusieurs couches : type résultat, tri déterministe, masquage des secrets dans les journaux, erreurs applicatives.

### 1.1 Principes d'Ingénierie & Règles d'Or

1. **`types/` sans code exécutable (`SPEC-ARCH-01` AC-5) :** uniquement `interface` et `type`, imports par `import type`. Aucune classe, aucun `enum`, aucune constante.
2. **Ports orientés besoin :** un port décrit ce dont un service a besoin, pas la bibliothèque qui le réalise. Aucun type de `pg`, `nodemailer`, `argon2` ou `xmlbuilder2` n'apparaît dans `types/`. Seuls les types d'Express sont admis dans `http.types.ts`.
3. **Une seule source du temps (`ADR-011` point 6) :** le port `Horloge` (`maintenant()`) est la seule façon d'obtenir l'instant courant côté serveur. Son implémentation système est l'unique exception à l'interdiction de `Date.now()` (`ADR-012` point 6).
4. **`utils/` pur :** zéro I/O, zéro horloge, zéro état global ; aucune mutation des arguments (`SPEC-ARCH-08` AC-2).

---

## 2. Graphes Acycliques de Dépendances (DAG Macro & Micro)

### 2.1 Positionnement dans le DAG Macro

```text
       ┌───────────────────────────────┐
       │           shared/             │
       └───────────────▲───────────────┘
                       │
       ┌───────────────┴───────────────┐
       │   server/src/types/  (N0)     │  ports, AppConfig, registre de routes
       └───────────────▲───────────────┘
                       │
       ┌───────────────┴───────────────┐
       │   server/src/utils/  (N1)     │  résultat, tri, masquage, erreurs
       └───────────────▲───────────────┘
                       │
       ┌───────────────┴───────────────┐
       │ domain ∥ libs ∥ config (N2) → services (N3) → … │
       └───────────────────────────────┘
```

### 2.2 Micro-DAG Intra-Couche (Ordre Topologique Strict)

$$\text{types} \prec \text{utils}$$

Au sein de `types/`, `app-config.types.ts` et `http.types.ts` peuvent référencer les autres ports ; aucun port n'importe `app-config.types.ts` ni `http.types.ts`. Au sein de `utils/`, les quatre fichiers sont indépendants.

---

## 3. Inventaire & Arborescence des Fichiers

### 3.1 Schéma d'Arbre de Scène

```text
server/src/
├── types/
│   ├── clock.types.ts                    # [SRV-TYP-001] Port Horloge (maintenant)
│   ├── logger.types.ts                   # [SRV-TYP-002] Port Journaliseur structuré
│   ├── database.types.ts                 # [SRV-TYP-003] Port d'accès base et transaction
│   ├── account-repository.types.ts       # [SRV-TYP-004] Dépôt comptes (inscription, CGU, attestation d'âge), rôles, profil, consentement, jetons
│   ├── referential-repository.types.ts   # [SRV-TYP-005] Dépôt sentiers (critères de sécurité, alias), jonctions, points d'eau, spots, parcours
│   ├── weather-repository.types.ts       # [SRV-TYP-006] Dépôt cache externe, historique pluies, quotas
│   ├── admin-repository.types.ts         # [SRV-TYP-007] Dépôt forçages, alertes, paramètres
│   ├── weather-source.types.ts           # [SRV-TYP-008] Interface d'une source externe datée
│   ├── mailer.types.ts                   # [SRV-TYP-009] Transport de courriel
│   ├── password-hasher.types.ts          # [SRV-TYP-010] Hachage du mot de passe et jetons
│   ├── explanation-ai.types.ts           # [SRV-TYP-011] Client d'IA locale optionnelle
│   ├── gpx-tools.types.ts                # [SRV-TYP-012] Écriture XML GPX et validation XSD
│   ├── file-store.types.ts               # [SRV-TYP-013] Lecture de l'environnement et des fichiers de données, écriture des rapports
│   ├── app-config.types.ts               # [SRV-TYP-014] Configuration technique validée et figée
│   ├── http.types.ts                     # [SRV-TYP-015] Route du registre, contexte authentifié, contenu de session
│   └── scheduler.types.ts                # [SRV-TYP-016] Planificateur de tâches périodiques
└── utils/
    ├── result.utils.ts                   # [SRV-UTL-001] Type résultat succès / échec
    ├── stable-order.utils.ts             # [SRV-UTL-002] Tri stable par identifiant, sans mutation
    ├── log-redaction.utils.ts            # [SRV-UTL-003] Masquage des champs sensibles
    └── app-error.utils.ts                # [SRV-UTL-004] Erreurs applicatives typées (statut + message)
```

### 3.2 Tableau Normalisé des Fichiers du Module

<!-- SIGNATURE-INVENTORY-START -->
| fileId | filepath | file description |
| :--- | :--- | :--- |
| SRV-TYP-001 | server/src/types/clock.types.ts | Port `Horloge` (`maintenant()`), seule source de l'instant courant côté serveur (`ADR-011` point 6). |
| SRV-TYP-002 | server/src/types/logger.types.ts | Port du journaliseur structuré (niveaux, champs), seul canal d'écriture des journaux (`ADR-012` `no-console`). |
| SRV-TYP-003 | server/src/types/database.types.ts | Port d'accès à la base : exécution de requêtes, transaction, fermeture du pool. |
| SRV-TYP-004 | server/src/types/account-repository.types.ts | Port du dépôt des comptes : création avec la date d'inscription, la date et la version des CGU acceptées et l'attestation d'âge ; rôles, compteur d'échecs et fin de blocage, profil, classement, consentement, jetons de réinitialisation, suppression des sessions d'un compte. |
| SRV-TYP-005 | server/src/types/referential-repository.types.ts | Port du dépôt des référentiels : lecture des sentiers, jonctions, points d'eau, spots et parcours pilotes ; critères de sécurité des sentiers pilotes (zone, période, statut de validation) lus et écrits avec le sentier ; alias de sources lus et écrits avec sentiers et spots (`ADR-007`) ; écriture transactionnelle d'un import et des retraits. |
| SRV-TYP-006 | server/src/types/weather-repository.types.ts | Port du dépôt météo : cache daté par secteur et par source, historique des pluies par zone et par heure, compteurs de quota par source et par jour. |
| SRV-TYP-007 | server/src/types/admin-repository.types.ts | Port du dépôt d'administration : forçages d'état avec auteur, date et motif ; alertes et rattachements ; paramètres et leur historique. |
| SRV-TYP-008 | server/src/types/weather-source.types.ts | Interface d'une source externe (`ADR-005`) : collecte pour un secteur, réponse datée, échecs typés (panne, délai dépassé, réponse illisible, quota). |
| SRV-TYP-009 | server/src/types/mailer.types.ts | Port du transport de courriel (envoi du lien de réinitialisation). |
| SRV-TYP-010 | server/src/types/password-hasher.types.ts | Port de hachage : hacher et vérifier un mot de passe, générer un jeton aléatoire et son empreinte. |
| SRV-TYP-011 | server/src/types/explanation-ai.types.ts | Port du client d'IA locale (`ADR-009`) : reformulation d'un texte type à partir des seuls faits d'explication, avec délai maximal. |
| SRV-TYP-012 | server/src/types/gpx-tools.types.ts | Ports d'écriture d'un document GPX en XML et de validation contre le schéma XSD GPX 1.1. |
| SRV-TYP-013 | server/src/types/file-store.types.ts | Port de lecture des données de démarrage : variables d'environnement brutes, fichiers de données (découpage météo, tables de règles, fichiers d'import, schéma XSD GPX) et écriture des rapports. `SRV-LIB-001` en implémente la partie environnement. |
| SRV-TYP-014 | server/src/types/app-config.types.ts | Forme de la configuration **technique** validée et figée au démarrage : réglages techniques, découpage météo, tables de règles. Le jeu de paramètres métier n'en fait pas partie : il est fourni par `parameters.service.ts` au début de chaque calcul et figé pour la durée de ce calcul (`ADR-003` point 5). |
| SRV-TYP-015 | server/src/types/http.types.ts | Définition d'une route du registre unique (méthode, chemin, niveau d'accès, gestionnaire) et contexte de requête authentifiée (compte, rôles) ; forme du contenu de session : identifiant du compte, description du tracé validé (type, arêtes et sens, positions projetées, aller-retour, empreinte des critères). |
| SRV-TYP-016 | server/src/types/scheduler.types.ts | Port du planificateur de tâches périodiques (programmer, arrêter), utilisé par la collecte météo. |
| SRV-UTL-001 | server/src/utils/result.utils.ts | Type résultat succès / échec et constructeurs, pour les fonctions qui renvoient un motif au lieu de lever une exception. |
| SRV-UTL-002 | server/src/utils/stable-order.utils.ts | Tri stable par identifiant sur une copie, garant de l'indépendance à l'ordre d'itération (`ADR-008` point 4). |
| SRV-UTL-003 | server/src/utils/log-redaction.utils.ts | Masquage récursif du mot de passe, de son haché, des jetons et des identifiants de session avant journalisation (`CASE-AUTH-25`). |
| SRV-UTL-004 | server/src/utils/app-error.utils.ts | Erreurs applicatives typées (requête invalide, non authentifié, interdit, introuvable, conflit) portant un statut HTTP et un message neutre. |
<!-- SIGNATURE-INVENTORY-END -->

---

## 4. Spécifications Extérieures des Contrats & Rôles

- **`AppConfig` figé :** l'objet produit par le service de configuration porte la configuration **technique** (réglages techniques, découpage météo, tables de règles) ; il est figé (`Object.freeze` en profondeur) au démarrage, avant injection ; aucun service ne le modifie (`SPEC-ARCH-05` portée). Le jeu de paramètres métier n'en fait pas partie : `parameters.service.ts` le fournit **au début de chaque calcul**, figé pour la durée de ce calcul, et il est passé tel quel aux moteurs (`ADR-003` point 5, `ADR-008` point 2).
- **Compteur d'échecs atomique :** `account-repository.types.ts` expose une opération d'incrément atomique du compteur, pour que deux tentatives simultanées depuis deux appareils comptent deux fois (`ADR-004`).
- **Source datée :** une réponse de `weather-source.types.ts` porte toujours une date ; quand le producteur n'en fournit pas, la date de réception est renvoyée et marquée comme telle (`SPEC-METEO-06` cas limite 6). Chaque issue d'échec est un cas distinct, pour que la matrice de `REQ-103` puisse tous les simuler (`ADR-011` point 8).
- **Entrée de l'IA restreinte :** le port `explanation-ai.types.ts` ne reçoit que les faits d'explication et le texte type ; son type exclut par construction toute donnée du profil (`ADR-009` point 2, `SPEC-CALC-07` AC-5).
- **Registre des routes :** `http.types.ts` impose un niveau d'accès sur chaque route. Les routes `/api/moi/…` ne déclarent aucun paramètre d'identifiant de compte (`ADR-004`, `ADR-011` point 19).
- **Erreurs neutres :** `app-error.utils.ts` ne transporte jamais de détail technique (requête SQL, pile) ; seul le middleware d'erreur décide du message renvoyé (`SPEC-ARCH-04` AC-3).

---

## 5. Matrice des Dépendances & Flux d'Imports

| Couche source | Ce qu'elle PEUT importer | Ce qu'elle NE PEUT PAS importer | Qui PEUT l'importer | Sanctions & Contrôles Vitest |
| :--- | :--- | :--- | :--- | :--- |
| **`server/src/types/` (N0)** | `shared/` (par `import type`), types d'Express (`import type`, `http.types.ts` seulement) | Tout autre dossier de `server/src/`, tout code exécutable, tout import de valeur | Toutes les couches de `server/src/` | `CASE-ARCH-04`, `CASE-ARCH-05` |
| **`server/src/utils/` (N1)** | `shared/`, `types/` | `domain/`, `libs/`, `config/`, `services/`, N4 à N6, toute I/O, `process.env`, `Date.now()` | Toutes les couches de `server/src/` à partir de N2 | `CASE-ARCH-04`, `CASE-ARCH-06`, `CASE-ARCH-09` |

---

## 6. Attestation de Validation & Conformité

### 6.1 Matrice de Traçabilité

| ID Fichier | Specs couvertes | ADRs liés | CASEs associés |
| :--- | :--- | :--- | :--- |
| `SRV-TYP-001` | `SPEC-ARCH-02`, `SPEC-METEO-06`, `SPEC-AUTH-04` | `ADR-011`, `ADR-012` | `CASE-ARCH-07`, `CASE-ARCH-13` |
| `SRV-TYP-002` | `SPEC-AUTH-04` (journaux sans secret) | `ADR-004`, `ADR-012` | `CASE-AUTH-25` |
| `SRV-TYP-003` | `SPEC-ARCH-04` | `ADR-002` | `CASE-ARCH-13`, `CASE-ARCH-14` |
| `SRV-TYP-004` | `SPEC-AUTH-01..11` | `ADR-002`, `ADR-004` | `CASE-AUTH-01..08`, `CASE-AUTH-20..26`, `CASE-AUTH-45..48` |
| `SRV-TYP-005` | `SPEC-REF-01..06` | `ADR-002`, `ADR-007` | `CASE-REF-14..24`, `CASE-REF-29..30` |
| `SRV-TYP-006` | `SPEC-METEO-01`, `SPEC-METEO-05`, `SPEC-METEO-06` | `ADR-002`, `ADR-005` | `CASE-METEO-01..06`, `CASE-METEO-19..24` |
| `SRV-TYP-007` | `SPEC-ADMIN-02`, `SPEC-ADMIN-03` | `ADR-002`, `ADR-003` | `CASE-ADMIN-02..04` |
| `SRV-TYP-008` | `SPEC-METEO-01`, `REQ-103` | `ADR-005`, `ADR-011` | `CASE-METEO-25..31` |
| `SRV-TYP-009` | `SPEC-AUTH-03` | `ADR-004` | `CASE-AUTH-15..19` |
| `SRV-TYP-010` | `SPEC-AUTH-04`, `REQ-114` | `ADR-004` | `CASE-AUTH-20..26` |
| `SRV-TYP-011` | `SPEC-CALC-07` | `ADR-009` | `CASE-CALC-28..32` |
| `SRV-TYP-012` | `SPEC-GPX-02`, `SPEC-GPX-03` | `ADR-010` | `CASE-GPX-16..20` |
| `SRV-TYP-013` | `SPEC-ARCH-05`, `SPEC-REF-04` | `ADR-003`, `ADR-007`, `ADR-008` | `CASE-ARCH-16..18` |
| `SRV-TYP-014` | `SPEC-ARCH-05` | `ADR-003` | `CASE-ARCH-16`, `CASE-ARCH-19` |
| `SRV-TYP-015` | `SPEC-AUTH-08`, `SPEC-GPX-01`, `SPEC-GPX-02`, `REQ-106` | `ADR-004`, `ADR-010`, `ADR-011` | `CASE-AUTH-39`, `CASE-AUTH-40` |
| `SRV-TYP-016` | `SPEC-METEO-01` AC-5 | `ADR-005` | `CASE-METEO-01..06` |
| `SRV-UTL-001` | `SPEC-ARCH-08` | — | `CASE-ARCH-28` |
| `SRV-UTL-002` | `SPEC-CALC-08`, `REQ-107` | `ADR-008` | `CASE-CALC-33..36`, `CASE-ARCH-08` |
| `SRV-UTL-003` | `SPEC-AUTH-04`, `REQ-114` | `ADR-004`, `ADR-011` | `CASE-AUTH-25` |
| `SRV-UTL-004` | `SPEC-ARCH-04` | `ADR-001` | `CASE-ARCH-15` |

### 6.2 Sceau Formel d'Attestation

Ce document fixe l'inventaire cible des niveaux N0 et N1 du backend : 20 fichiers (`SRV-TYP-001..016`, `SRV-UTL-001..004`). La conformité (aucun code exécutable dans `types/`, aucune I/O dans `utils/`) sera vérifiée par `CASE-ARCH-04`, `CASE-ARCH-05`, `CASE-ARCH-06` et la réconciliation d'inventaire (`CASE-ARCH-32`) dès la création du code.

*Document proposé pour les fondations du backend (`server/src/types/`, `server/src/utils/`), en attente de validation collégiale.*
