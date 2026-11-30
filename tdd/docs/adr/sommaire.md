# ADR — index

Décisions d'architecture du projet **MeteoSport**.  
Gabarit : `ADR-000-template.md`.

| ADR | Titre | Statut | Ancrage CDC |
|---|---|---|---|
| [ADR-001](./ADR-001-architecture-stack-locale.md) | Architecture applicative, stack technique et déploiement local Docker | proposé | REQ-101, REQ-102, REQ-109, REQ-111 |
| [ADR-002](./ADR-002-persistance-donnees-spatiales.md) | Persistance des données, géométries et historique interne des pluies | proposé | REQ-015, REQ-019, REQ-021 à REQ-023, REQ-032, REQ-102, REQ-104, REQ-111, REQ-113, R-08, R-10, R-11, R-13 |
| [ADR-003](./ADR-003-parametrage-externalise.md) | Externalisation et validation du paramétrage | proposé | REQ-108, REQ-115, R-03, R-07, R-12, R-17, R-20 |
| [ADR-004](./ADR-004-securite-auth-rgpd.md) | Authentification, sessions multi-appareils, sécurité et RGPD | proposé | REQ-015 à REQ-020, REQ-105, REQ-106, REQ-114, R-13, R-14, R-16 |
| [ADR-005](./ADR-005-sources-gratuites-quotas-cache.md) | Sources de données gratuites, quotas et stratégie de cache | proposé | REQ-007, REQ-021, REQ-024, REQ-031, REQ-102, REQ-103, REQ-104, REQ-108, REQ-113, R-07, R-08, R-10, R-18, R-19 |
| [ADR-006](./ADR-006-frontend-pwa-cartographie.md) | Interface mobile-first, PWA connectée, cartographie et purge locale | proposé | REQ-101, REQ-109, REQ-015, REQ-019, REQ-102, REQ-014, REQ-032 |
| [ADR-007](./ADR-007-graphe-sentiers-import-routage.md) | Import des référentiels, graphe des sentiers et moteur de routage | proposé | REQ-001 à REQ-004, REQ-008, REQ-010, REQ-014, REQ-023, REQ-032, REQ-102 à REQ-104, REQ-107, REQ-111, REQ-113, R-01 à R-08, R-10, R-11, R-19, Contrainte 4 |
| [ADR-008](./ADR-008-moteurs-calcul-deterministes.md) | Isolation des moteurs de calcul déterministes et évaluation des règles | proposé | REQ-005, REQ-012 à REQ-014, REQ-023 à REQ-025, REQ-028, REQ-029, REQ-107, R-02, R-05 à R-10, R-12, R-17, R-19, R-20 |
| [ADR-009](./ADR-009-explications-textes-types-ia.md) | Rédaction des explications : textes types et option IA gratuite | proposé | REQ-009, REQ-102, REQ-111, R-05 |
| [ADR-010](./ADR-010-generation-validation-gpx.md) | Génération, simplification de trace et validation GPX 1.1 | proposé | REQ-011, REQ-110, R-01, R-09 (appui : REQ-105, REQ-109, REQ-115, R-02, R-14, R-16, R-19, Contraintes 6 et 9) |
| [ADR-011](./ADR-011-strategie-tests-tdd.md) | Stratégie de tests automatisés, traçabilité CASE et simulation de pannes | proposé | REQ-103, REQ-105, REQ-106, REQ-107, REQ-109, REQ-110, REQ-114 |
| [ADR-012](./ADR-012-controle-qualite-statique.md) | Contrôle qualité statique du code et barrière de fusion | proposé | Indirect : Contrainte 2, REQ-102, REQ-107, REQ-114 (aucune exigence de qualité du code dans le CDC) |

## Description des ADR

### `ADR-001` — Architecture applicative, stack technique et déploiement local Docker
- **Domaines concernés :** `ARCH` (transverse)
- **Décisions à trancher :** Séparation en double instance Docker orchestrée via Docker Compose (`localhost`, coût zéro) sur un monorepo `npm workspaces` à 3 workspaces (`shared/src/`, `web/src/`, `server/src/`) structuré en Double DAG par couches techniques (`SPEC-ARCH-01` à `SPEC-ARCH-09`) : instance frontend React 19 (TypeScript, `web/src/`) compilée avec Vite et servie par Nginx (proxy `/api`), instance backend Express 5 (Node.js LTS / TypeScript, `server/src/`, unique Composition Root `server/src/index.ts`) et workspace partagé isomorphe (`shared/src/`).

### `ADR-002` — Persistance des données, géométries et historique interne des pluies
- **Domaines concernés :** `REF`, `METEO`, `AUTH`, `ADMIN`
- **Décisions à trancher :** Choix du SGBD local capable de gérer les entités relationnelles (comptes, profils, consentements, forçages, alertes), les géométries 3D avec altitudes (sentiers, jonctions, points d'eau, spots, emprises des zones météo) et les séries temporelles (historique interne des pluies par zone et par heure, avec purge automatique au-delà de la durée de conservation paramétrée).

### `ADR-003` — Externalisation et validation du paramétrage
- **Domaines concernés :** `ARCH`, `METEO`, `CALC`, `TRAIL`, `GPX`, `AUTH`, `REF`
- **Décisions à trancher :** Séparation nette entre (1) les paramètres scalaires **métier** (`REQ-115` et extensions métier : paliers VMA, valeurs par défaut, seuils, pourcentage de VMA de l'allure, plages de durée cible par palier `SPEC-TRAIL-04`, âges maximaux dont vigilances `SPEC-METEO-06`, fenêtre des pluies récentes, distance maximale point d'eau–tracé, tolérances GPX, durée de conservation historique des pluies `ADR-002`, future durée de conservation `ZO-26`) stockés en base et modifiables via l'espace d'administration (choix assumé des développeurs hors `REQ-023` / `SPEC-ADMIN-01`), et (2) les paramètres **techniques d'exploitation** (plafonds et marge de quotas `SPEC-ARCH-05` AC-4, seuils/durées `AUTH` et `SMTP` `ADR-004`, fonds de carte `ADR-006`, paramètres graphe/routage `ADR-007`, paramètres et connexion API Ollama `ADR-009`) ainsi que le découpage météo GeoJSON (`REQ-108`), validés par `Zod` au démarrage hors UI administrateur. Validation bloquante du chevauchement des zones dans `server/src/domain/` (`SPEC-METEO-02` AC-3) et signalement non bloquant des zones disparues (`SPEC-METEO-02` AC-5).

### `ADR-004` — Authentification, sessions multi-appareils, sécurité et RGPD
- **Domaines concernés :** `AUTH`, `ADMIN`
- **Décisions à trancher :** Mécanisme de sessions serveur révocables immédiatement sur tous les appareils à la suppression du compte (`SPEC-AUTH-10` AC-4) tout en maintenant les sessions actives lors d'un blocage (`SPEC-AUTH-04` AC-8) ; hachage non réversible des mots de passe ; compteur d'échecs porté par le compte et message neutre anti-énumération ; réception locale gratuite des liens de réinitialisation pour la démo (`SPEC-AUTH-03`) ; contrôle d'accès par rôle (RBAC strict empêchant l'administrateur d'accéder aux données personnelles, `SPEC-AUTH-08`) et format standard de l'export RGPD (`SPEC-AUTH-09`).

### `ADR-005` — Sources de données gratuites, quotas et stratégie de cache
- **Domaines concernés :** `METEO`, `PECHE`, `REF`
- **Décisions à trancher :** Sélection et documentation du catalogue des sources gratuites couvrant La Réunion (`REQ-113` : météo horaire 3 jours, vigilances officielles, données marines, état des sentiers ou saisie manuelle admin, points d'eau) ; calcul astronomique local du solunaire sans appel API (`SPEC-METEO-01`) ; marquage « sans source » si un critère de pêche de `REQ-024` (hors clarté estimée) n'a pas de source gratuite (`REQ-024`) ; cache serveur par zone et par spot respectant la fréquence de mise à jour des sources (`SPEC-METEO-01` AC-5), horodatage (`REQ-104`) et détection de péremption sans extrapolation (`R-07`).

### `ADR-006` — Interface mobile-first, PWA connectée, cartographie et purge locale
- **Domaines concernés :** `ARCH`, `AUTH`, `TRAIL`, `PECHE`
- **Décisions à trancher :** Configuration du manifeste et du Service Worker minimal en mode `injectManifest` (`web/src/app/sw.ts`, approche technique « PWA connectée » de `SPEC-ARCH-06`, terme d'équipe distinct du CDC) permettant l'installation sur écran d'accueil (`REQ-101`, `SPEC-ARCH-06` AC-1) et l'affichage de l'écran d'indisponibilité hors connexion (`REQ-109`, `SPEC-ARCH-06` AC-2, sonde `GET /api/sante`) sans stockage hors ligne des données métier ni bibliothèque tierce de cache de requêtes ; purge complète du stockage navigateur et des caches de l'application web orientée mobile à la déconnexion et à la suppression de compte (`SPEC-AUTH-02` AC-7, `SPEC-AUTH-10` AC-5, `SPEC-ARCH-06` AC-3) avec `GET /api/auth/session` ; `CSS Modules` (`SPEC-ARCH-06`) et Micro-DAG `web/src/` ; choix de la bibliothèque cartographique et des fonds de carte libres gratuits (`REQ-014`, `REQ-032`).

### `ADR-007` — Import des référentiels, graphe des sentiers et moteur de routage
- **Domaines concernés :** `REF`, `TRAIL`, `METEO`
- **Décisions à trancher :** Format des fichiers d'import exécutés par l'équipe projet (`SPEC-REF-04` : géométries, altitudes, cotations, alias de sources, points d'eau, composition et critères du panel pilote) ; modélisation du graphe des sentiers et algorithme de routage sous contraintes (dénivelé, difficulté maximale, recherche par distance ou durée, parcours proche en cas d'impasse, trajet conseillé sur le panel pilote) ; découpage précalculé des tronçons par zone météo au démarrage et articulation avec le sous-découpage dynamique par créneau horaire dans les moteurs de calcul (`SPEC-METEO-04` AC-5).

### `ADR-008` — Isolation des moteurs de calcul déterministes et évaluation des règles
- **Domaines concernés :** `CALC`, `PECHE`, `COMP`, `TRAIL` (appui `REF`)
- **Décisions à trancher :** Conception en fonctions pures isolées dans `server/src/domain/` (entrées explicites incluant date/heure et paramètres, sans effet de bord ni appel IA) pour garantir la reproductibilité stricte sur jeux de référence (`REQ-107`, `SPEC-CALC-08`) ; moteur déclaratif d'évaluation des règles de sécurité et de l'état des sentiers du panel pilote (`SPEC-TRAIL-05`), de la grille générale du verdict, du scoring pêche et du comparateur ; emplacement documentaire des références publiques citées et des dates de validation client (`R-05`).

### `ADR-009` — Rédaction des explications : textes types et option IA gratuite
- **Domaines concernés :** `CALC`, `ARCH`
- **Décisions à trancher :** Socle garanti par textes types (templates déterministes) pour expliquer le verdict et le trajet conseillé (`SPEC-CALC-07`) ; option IA désactivée par défaut (`IA_ACTIVE=false`), sans aucun modèle ni conteneur d'inférence géré dans le projet — uniquement un adaptateur HTTP backend vers une API Ollama externe configurée par variables d'environnement (`OLLAMA_BASE_URL`, `OLLAMA_MODEL`, `IA_DELAI_ATTENTE=4000`) ; garde-fous si activée : zéro donnée personnelle transmise (`SPEC-CALC-07` AC-5), délai maximal d'attente avec repli immédiat sur les textes types et contrôle de fidélité aux résultats calculés.

### `ADR-010` — Génération, simplification de trace et validation GPX 1.1
- **Domaines concernés :** `GPX` (appui `CALC`, et secondairement `TRAIL`, `ARCH`, `AUTH`)
- **Décisions à trancher :** Conservation du tracé validé dans la session serveur (`SPEC-GPX-01`, `ADR-004`) ; sérialisation conforme au schéma public GPX 1.1 (trace continue aller/retour, altitudes du référentiel, points de passage pour les points d'eau avec avertissement `R-09`, mention d'aide indicative, zéro donnée personnelle ni temps estimé) ; algorithme de simplification des traces longues respectant le plafond de points, les tolérances d'écart/distance et la préservation des points clés (`SPEC-GPX-03` AC-4) ; validation XSD systématique à la production avant remise du fichier.

### `ADR-011` — Stratégie de tests automatisés, traçabilité CASE et simulation de pannes
- **Domaines concernés :** `ARCH` (transverse TDD : tous domaines)
- **Décisions à trancher :** Choix des frameworks et runners de test (unitaires purs pour `CALC`/`PECHE`/`COMP`/`TRAIL`/`GPX` sur jeux de référence `REQ-107`, intégration API Express pour `AUTH`/`ADMIN`/`METEO`/`GPX`/paramètres et service/CLI pour `REF`, composants front pour le client HTTP et la purge, bout en bout Playwright pour l'installation/hors connexion `REQ-109`/purge navigateur) ; convention de nommage garantissant la traçabilité `CASE-<DOM>-<nn>` dans `tests/` ; stratégie de mocks/stubs pour simuler la coupure et la péremption de chaque source externe (`REQ-103`) ; validation automatisée des schémas GPX 1.1 (`REQ-110`) et des accès croisés (`REQ-105`, `REQ-106`).

### `ADR-012` — Contrôle qualité statique du code et barrière de fusion
- **Domaines concernés :** `ARCH` (transverse)
- **Décisions à trancher :** Niveau d'exigence de TypeScript (`strict`, `noUncheckedIndexedAccess`, `verbatimModuleSyntax: true`) et vérification des types, que Vite, Vitest et `tsx` ne font pas ; outil d'analyse statique et de formatage ; règles de lint qui font respecter les règles d'architecture des autres ADR (horloge unique `ADR-011`, pureté zéro-I/O des moteurs `ADR-008` / `SPEC-ARCH-02`, passage par le journaliseur `ADR-004`, étanchéité du Double DAG `ADR-001` / `SPEC-ARCH-01`..`03`) ; secrets hors du dépôt (clé Météo-France, `ADR-005`) ; intégration continue sur chaque demande de fusion, coordonnée avec les points 2 bis et 22 d'`ADR-011`, et partage entre `npm run qualite` bloquant, suite `CASE-ARCH-*` / rapports `reports/`, contrôles affichés sans bloquer et revue humaine.

**Non retenus (explicite) :**

- **Hébergement cloud et infrastructure de production** — motif : le client exige une démonstration fonctionnelle en local avant tout investissement (`REQ-111`, `CR-001/Q37`).
- **Mode hors-ligne complet en PWA *(approche technique d'équipe ≠ CDC)* (cache cartographique et données métier)** — motif : hors périmètre ; l'application exige une connexion active (`SPEC-ARCH-06` : PWA connectée) et le fichier `.gpx` prend le relais sur le terrain (`REQ-101`, `REQ-109`, `CR-001/Q27`).
- **Synchronisation directe avec les montres et plateformes GPS** — motif : hors périmètre ; le téléchargement d'un fichier `.gpx` standard suffit (`REQ-011`, `REQ-110`, `CR-001/Q19`).
- **Recours à une IA pour les calculs physiologiques, le routage ou le verdict de sécurité** — motif : interdit par règle métier ; calculs exclusivement déterministes par règles fixes (`R-05`, `REQ-107`, `CR-001/Q21`).
- **Sources de données ou API payantes** — motif : contrainte ferme de coût récurrent nul (`0 €`) (`REQ-102`, `CR-001/Q07`, `CR-001/Q28`).
- **Cartographie SIG détaillée des zones réglementées en mer (Réserve marine, risque requin)** — motif : hors périmètre ; remplacée par des alertes génériques rattachées aux spots par l'administrateur (`REQ-027`, `R-11`, `CR-001/Q32`).

Chaîne : `CDC` → **ADR-001…** → specs → CASE → code.
planification.md#L20-32
ADR-011-strategie-tests-tdd.md
ADR-011-strategie-tests-tdd.md
arbitrages.md
arbitrages.md
arbitrages.md
arbitrages.md
arbitrages.md
arbitrages.md
arbitrages.md
arbitrages.md
arbitrages.md
arbitrages.md
arbitrages.md
arbitrages.md
arbitrages.md
arbitrages.md
arbitrages.md
arbitrages.md
planification.md
planification.md
planification.md
planification.md
planification.md
planification.md
planification.md
arbitrages.md#L771-984
sommaire.md
ADR-010-generation-validation-gpx.md#L1-100
ADR-010-generation-validation-gpx.md#L101-200
ADR-010-generation-validation-gpx.md#L201-290
sommaire.md#L65-80
arbitrages.md#L774-873
arbitrages.md#L874-984
ADR-010-generation-validation-gpx.md#L291-348
ADR-011-strategie-tests-tdd.md#L1-100
ADR-011-strategie-tests-tdd.md#L101-169
ADR-011-strategie-tests-tdd.md#L381-439
ADR-011-strategie-tests-tdd.md#L490-548
ADR-012-controle-qualite-statique.md#L61-134
ADR-012-controle-qualite-statique.md#L276-348
planification.md#L1-32
ADR-011-strategie-tests-tdd.md#L170-269
ADR-011-strategie-tests-tdd.md#L270-369
ADR-011-strategie-tests-tdd.md#L440-489
ADR-012-controle-qualite-statique.md#L1-60
ADR-012-controle-qualite-statique.md#L135-234
ADR-012-controle-qualite-statique.md#L235-275
ADR-003-parametrage-externalise.md#L90-150
ADR-004-securite-auth-rgpd.md#L225-275
export-gpx.md#L1-100
export-gpx.md#L101-200
architecture.md#L265-295
architecture.md#L785-815
architecture.md#L1-40
architecture.md#L750-780
ADR-010-generation-validation-gpx.md
ADR-010-generation-validation-gpx.md
ADR-010-generation-validation-gpx.md
ADR-010-generation-validation-gpx.md
ADR-010-generation-validation-gpx.md
ADR-004-securite-auth-rgpd.md
ADR-011-strategie-tests-tdd.md
ADR-011-strategie-tests-tdd.md
ADR-011-strategie-tests-tdd.md
ADR-011-strategie-tests-tdd.md
ADR-011-strategie-tests-tdd.md
ADR-011-strategie-tests-tdd.md
architecture.md
architecture.md
architecture.md
architecture.md#L745-756
ADR-012-controle-qualite-statique.md
ADR-012-controle-qualite-statique.md
ADR-012-controle-qualite-statique.md
ADR-012-controle-qualite-statique.md
ADR-012-controle-qualite-statique.md
sommaire.md
Applying ARB-ADR-012-01 and ARB-ADR-012-02 in ADR-012 and sommaire.md
