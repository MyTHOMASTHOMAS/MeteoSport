# ADR-011 — Stratégie de tests automatisés, traçabilité CASE et simulation de pannes

**Statut :** proposé
**Date :** 26/11/2026
**Décidé par :** équipe projet

---

## Contexte

Le projet suit la chaîne du kit TDD :
`CR → REQ → SPEC → CASE → test automatisé → code → commit`. Chaque cas de test
documentaire (`tdd/tests/cases/<domaine>/CASE-<DOM>-<nn>.md`) devient un test
automatisé écrit **avant** le code (rouge, puis vert). Une rupture dans la
chaîne est un trou de couverture.

Plusieurs exigences du CDC ne se prouvent que par des tests, et le CDC dit
lesquels :

| Exigence | Ce que le CDC demande de vérifier |
|---|---|
| `REQ-103` | Couper chaque source, puis simuler une donnée périmée : message par secteur, aucune valeur inventée (`R-07`). |
| `REQ-105` | Accès croisé entre deux comptes, pour chaque opération (consulter, modifier, exporter, supprimer). |
| `REQ-106` | Accès à l'espace d'administration avec un compte ordinaire. |
| `REQ-107` | Tests automatisés sur des jeux de données de référence. |
| `REQ-110` | Contrôle du fichier `.gpx` (format standard), puis import sur les appareils de test. |
| `REQ-114` | Conservation des mots de passe ; connexions échouées répétées. |

Les ADR précédents ont renvoyé ici des points précis :

- `ADR-001` — monorepo `npm workspaces` à 3 workspaces (`shared/src/`, `web/src/`, `server/src/`) en Double DAG, Express 5 et React 19 / Vite, Docker Compose ; recette sur les images compilées.
- `ADR-002` — PostgreSQL / PostGIS ; les tests d'intégration utilisent la même
  image ; tests reproductibles sur un poste neuf.
- `ADR-003` — chaque paramètre métier scalaire a un test « modification via API admin → effet immédiat », plus les refus (hors bornes, incohérences croisées) et le jeu figé en cours de calcul ; les paramètres techniques et le découpage GeoJSON (`SPEC-ARCH-05`) sont testés au démarrage / réinstanciation, avec signalement des références invalides et refus du chevauchement de zones.
- `ADR-004` — session relue en base à chaque requête ; routes `/api/moi/…` sans
  identifiant de compte ; routes `/api/admin/…` réservées ; Mailpit ; aucun
  secret dans les journaux (`CASE-AUTH-25`).
- `ADR-005` — chaque source est derrière une interface ; les tests la
  remplacent par une source simulée pour la couper ou la rendre périmée.
- `ADR-006` — `CASE-AUTH-52` et `CASE-AUTH-54` en vrai navigateur ; précache
  sans URL `/api/` ; écran d'indisponibilité en mode avion (`REQ-109`).
- `ADR-007` — graphe et routage en mémoire, en TypeScript, testables sans base.
- `ADR-008` — moteurs purs appelés avec un contexte complet ; égalité stricte
  avant arrondi ; un même contexte calculé deux fois donne le même résultat.
- `ADR-009` — textes types testés au mot près (`CASE-CALC-28` à `32`, dont contrôle mécanique de fidélité `CASE-CALC-31` et étanchéité de la requête IA `CASE-CALC-32`) ; IA lente, en erreur ou infidèle simulée.
- `ADR-010` — validation au schéma GPX 1.1 avant remise du fichier.

Contraintes : coût nul, outils libres et gratuits (`REQ-102`) ; trois
développeurs ; fin de cycle le 09/12/2026.

Quatre questions sont à trancher : les outils de test (lanceur, client HTTP des
tests d'API, navigateur) ; la base utilisée par les tests ; la simulation des
sources externes et du temps ; le contrôle de la correspondance entre CASE et
tests.

## Options envisagées

### Lanceur de tests (trois workspaces : `server`, `web`, `shared`)

#### Option V — Vitest

| | |
|---|---|
| Ce qu'elle apporte | TypeScript et modules ES sans configuration ; même configuration que Vite, déjà retenu pour le frontend (`ADR-001`) ; un seul outil pour les trois workspaces ; API proche de Jest (`expect`, `vi.fn`, minuteurs simulés) ; mode surveillance rapide pour le cycle rouge → vert. |
| Ce qu'elle coûte | Outil plus jeune que Jest ; certaines ressources d'aide en ligne sont écrites pour Jest et demandent une transposition. |
| Ce qu'elle rend difficile plus tard | Rien de notable : la syntaxe des tests est quasi identique à celle de Jest. |

#### Option J — Jest

| | |
|---|---|
| Ce qu'elle apporte | Référence historique, documentation abondante. |
| Ce qu'elle coûte | TypeScript via `ts-jest` ou Babel ; prise en charge des modules ES encore expérimentale ; une seconde chaîne de compilation à côté de Vite. |
| Ce qu'elle rend difficile plus tard | Aligner la configuration du frontend (`web` / Vite) et celle des tests. |

#### Option N — Lanceur intégré de Node.js (`node:test`)

| | |
|---|---|
| Ce qu'elle apporte | Aucune dépendance. |
| Ce qu'elle coûte | Simulation de modules et de minuteurs plus limitée ; rien pour les composants React : il faudrait un second outil côté `web`. |
| Ce qu'elle rend difficile plus tard | Partager utilitaires et conventions entre les trois workspaces. |

### Client HTTP des tests d'intégration de l'API

#### Option F — `fetch` natif de Node.js

| | |
|---|---|
| Ce qu'elle apporte | Aucune dépendance ; même API que le client HTTP de `web` ; les requêtes passent par une vraie connexion HTTP, comme en production. |
| Ce qu'elle coûte | L'application doit écouter sur un port local (port `0`, attribué par le système) ; `fetch` ne conserve pas les cookies : un petit client de test, maison, garde le cookie de session (un client par appareil simulé). |
| Ce qu'elle rend difficile plus tard | Rien de notable. |

#### Option ST — Supertest

| | |
|---|---|
| Ce qu'elle apporte | Appelle l'application sans port ; agents qui conservent les cookies ; assertions chaînées sur le statut et les en-têtes. |
| Ce qu'elle coûte | Une dépendance et une syntaxe de plus à apprendre, alors que les assertions de Vitest suffisent. |
| Ce qu'elle rend difficile plus tard | Rien de notable. |

### Tests dans un vrai navigateur

#### Option P — Playwright

| | |
|---|---|
| Ce qu'elle apporte | Coupure réseau simulée (`setOffline`) pour `REQ-109` ; plusieurs contextes isolés dans un même test, c'est-à-dire **deux appareils** pour `SPEC-AUTH-10` AC-4 ; lecture du stockage local, d'IndexedDB, des cookies (`document.cookie` et absence de cookie de session dans les contextes Playwright, `ADR-006`) et du stockage de cache pour `CASE-AUTH-52` et `54` ; Service Worker pris en charge sous Chromium. Libre et gratuit. |
| Ce qu'elle coûte | Navigateurs à télécharger ; tests lents (images à construire). |
| Ce qu'elle rend difficile plus tard | Rien de notable. |

#### Option C — Cypress

| | |
|---|---|
| Ce qu'elle apporte | Interface de mise au point agréable, gratuite en local. |
| Ce qu'elle coûte | Un seul onglet par test : deux appareils dans un même scénario demandent des contournements ; simulation hors connexion moins directe. |
| Ce qu'elle rend difficile plus tard | Les scénarios multi-appareils d'`AUTH`. |

### Base de données des tests d'intégration

#### Option B1 — Service `db-test` du Docker Compose

| | |
|---|---|
| Ce qu'elle apporte | Même image PostGIS que l'application, déclarée une seule fois (`ADR-002`) ; l'équipe utilise déjà Docker Compose (`ADR-001`) ; données en mémoire (`tmpfs`), donc rapides et effacées à l'arrêt. |
| Ce qu'elle coûte | Le service doit être démarré avant la suite (fait par le script de test). Une seule base : les fichiers d'intégration ne peuvent pas tourner en parallèle. |
| Ce qu'elle rend difficile plus tard | Paralléliser la suite d'intégration. |

#### Option B2 — Testcontainers (conteneur lancé par les tests eux-mêmes)

| | |
|---|---|
| Ce qu'elle apporte | Aucun service à démarrer à la main ; une base par fichier possible, donc parallélisme. |
| Ce qu'elle coûte | Une dépendance de plus ; accès à Docker depuis le processus de test ; version de l'image à reporter dans le code de test. |
| Ce qu'elle rend difficile plus tard | Rien : c'est la voie d'évolution si la suite devient lente. |

#### Option B3 — Base simulée en mémoire (`pg-mem`)

| | |
|---|---|
| Ce qu'elle apporte | Aucun Docker, très rapide. |
| Ce qu'elle coûte | **Pas de PostGIS**, comportement approché de PostgreSQL : un test vert ne prouve pas que l'application fonctionne. |
| Ce qu'elle rend difficile plus tard | Tout test qui touche aux géométries ou aux transactions. |

### Simulation des sources externes

#### Option S1 — Sources simulées en mémoire seulement

| | |
|---|---|
| Ce qu'elle apporte | Simple et rapide : une fausse implémentation de l'interface d'`ADR-005`. |
| Ce qu'elle coûte | Le code HTTP réel des adaptateurs (lecture de la réponse, délai dépassé, erreur 5xx, réponse illisible) n'est jamais exercé ; c'est pourtant là qu'une panne réelle se manifeste. |
| Ce qu'elle rend difficile plus tard | Détecter un adaptateur qui plante au lieu de signaler l'indisponibilité. |

#### Option S2 — Interception HTTP seulement (`msw`)

| | |
|---|---|
| Ce qu'elle apporte | Le vrai code des adaptateurs est exercé. |
| Ce qu'elle coûte | Chaque test métier (verdict, pêche, affichage) doit fabriquer des réponses HTTP brutes : tests longs, couplés au format de chaque API. |
| Ce qu'elle rend difficile plus tard | Changer de source : tous les tests métier sont à reprendre. |

#### Option S3 — Les deux, chacun à son niveau

| | |
|---|---|
| Ce qu'elle apporte | Interception HTTP pour tester chaque adaptateur ; sources simulées pour tout ce qui est au-dessus. |
| Ce qu'elle coûte | Deux mécanismes à connaître. |
| Ce qu'elle rend difficile plus tard | Rien de notable. |

## Décision

Nous retenons **Vitest** pour les tests unitaires, d'intégration et de
composants des trois workspaces (`server/`, `web/`, `shared/`), y compris
l'API Express, appelée par le **`fetch` natif** de Node.js sur une **vraie base
PostgreSQL / PostGIS** fournie par un service `db-test` du Docker Compose, et
**Playwright** pour les seuls comportements qui exigent un vrai
navigateur ; les sources externes sont simulées **à deux niveaux** (`msw` pour
les adaptateurs, sources simulées au-dessus) et le temps est piloté par une
**horloge injectée** ; chaque CASE a **son fichier de test**, nommé d'après lui,
et un script vérifie la correspondance CASE ↔ test.

### Niveaux de test

1. **Quatre niveaux, un critère de choix.** Un CASE est testé au niveau le plus
   bas qui peut le faire échouer.

   | Niveau | Outil | Ce qui tourne | Domaines et sujets |
   |---|---|---|---|
   | Unitaire | Vitest (incl. API compilateur TypeScript pour `ARCH`) | Une fonction, un module ou un audit AST/inventaire ; ni base, ni réseau, ni horloge réelle | `CALC`, `PECHE`, `COMP` (moteurs et évaluateur de règles, `ADR-008`) ; routage `TRAIL` (`ADR-007`) et évaluateur d'état/critères des sentiers (`SPEC-TRAIL-05`, `SPEC-REF-05`, `SPEC-TRAIL-07` `AC-12`) ; vérification documentaire `tdd/docs/regles-calcul.md` (`CASE-CALC-36`, `CASE-TRAIL-55`) ; sérialisation et simplification `GPX` ; gabarits d'explication et `controler` (`ADR-009`) ; calcul de fraîcheur ; fonctions pures et schémas `Zod` de `shared/src/` (`SPEC-ARCH-01`, `SPEC-ARCH-02`, `SPEC-ARCH-08`) ; immutabilité `readonly` + `Object.freeze` (`CASE-ARCH-27`) ; audits structurels `CASE-ARCH-01`..`12` et `CASE-ARCH-23`..`34` (Double DAG, pureté, confinement, compacité, nommage/TSDoc, réconciliation `tdd/docs/signature/`) ; audit coût nul `CASE-ARCH-36` |
   | Intégration API / service | Vitest + `fetch` natif (API) ou appel direct service/CLI | L'application Express complète (`creerApplication`) ou les services/CLI métier sur la base `db-test`, avec sources, courriel et IA simulés | `AUTH`, `ADMIN`, collecte et cache `METEO`, `GPX` (validation, relecture, non-remise `CASE-GPX-20`, session expirée `CASE-GPX-21`), paramètres scalaires métier (`ADR-003` Option C) via `/api/admin/...` (avec historique et jeu figé en cours de calcul) ; validation au démarrage / réinstanciation `creerApplication` des paramètres techniques env/statiques et du découpage GeoJSON (`CASE-ARCH-13`..`19`) ; persistance quota runtime `CASE-ARCH-37` ; imports `REF` (`SPEC-REF-04`, `CASE-REF-14`..`24`) par service/CLI sans route HTTP (`ADR-007`) ; `REQ-103`, `REQ-105`, `REQ-106`, `REQ-114` |
   | Composant | Vitest + Testing Library + jsdom | Un composant React ou un module du frontend (`web/src/`) | Seulement là où une règle se joue dans le navigateur : client HTTP unique (`GET /api/sante` au démarrage / `online`, `GET /api/auth/session`, `401` hors `POST /api/auth/connexion` → purge, erreur réseau → écran d'indisponibilité, `502`/`504` → service indisponible), `purgerDonneesLocales()` et affichage de la mention Open-Meteo (CC BY 4.0) (`ADR-006`) |
   | Bout en bout | Playwright (Chromium) | Les images compilées, lancées par Docker Compose | `CASE-AUTH-52` et `54` (purge du stockage navigateur, des caches et des cookies via `document.cookie` et contextes Playwright, `ADR-006`), `CASE-ARCH-20` à `22` (`REQ-101` / `REQ-109` en mode avion / purge), `CASE-ARCH-35` (smoke CI `La Possession → Mafate` + suite démo panel/pêche/comparateur, `REQ-111`), révocation sur un second appareil (`SPEC-AUTH-10` AC-4 / `CASE-AUTH-48`), précache sans `/api/` (`ADR-006`), mention Open-Meteo (CC BY 4.0), un parcours nominal recherche trail → téléchargement GPX (fiche manuelle pour `CASE-ARCH-37` quota runtime local et `CASE-GPX-18` montres/GPS) |

2. **Point d'entrée testable.** Le backend expose une fonction
   `creerApplication(dependances)` isolée (sans effet de bord à l'importation)
   dans `server/src/routes/app.routes.ts`, qui renvoie l'application Express
   **sans** l'écouter ; elle n'est importée que par le point d'entrée terminal
   `server/src/index.ts` (unique point d'écoute `listen`, signaux
   `SIGINT`/`SIGTERM`, planificateurs et arrêt propre de `connect-pg-simple`
   `close()` et des pools vérifié sans timer résiduel, `ADR-004`, `ADR-005`,
   `SPEC-ARCH-01`, `SPEC-ARCH-04`, `SPEC-ARCH-09`) et par les tests
   d'intégration sous `server/tests/`. Les dépendances injectées sont : horloge,
   configuration validée (`SPEC-ARCH-04` AC-1), registre des sources, transport
   de courriel, journaliseur, client d'IA, validateur XSD GPX (`ADR-010`), accès
   à la base. La production passe les vraies ; les tests passent des doubles.

   **Client de test de l'API.** Chaque fichier d'intégration démarre
   l'application sur le port `0` (choisi par le système) et l'arrête à la fin.
   Les requêtes passent par un petit utilitaire, `creerClientTest(adresse)`,
   qui enveloppe `fetch`, conserve le cookie de session renvoyé par l'API et
   le renvoie aux requêtes suivantes. Un client = un appareil : deux clients
   sur le même compte simulent deux appareils. Les vérifications (statut,
   en-têtes, corps) sont des assertions Vitest ordinaires.

2 bis. **Tests d'architecture (`CASE-ARCH-01` à `37`, coordination avec `ADR-012`).**
   - **Frontière avec `ADR-012` :** `npm run qualite` (`ADR-012`) exécute
     exclusivement `tsc --noEmit`, ESLint (`--max-warnings 0`, incluant les
     règles Double DAG, pureté, confinement et `Horloge`) et `prettier --check`.
   - **Suite `CASE-ARCH-*` sous Vitest (`server/tests/tests-unitaires/arch/` ou
     workspace concerné) :** les contrôles AST, graphe de dépendances,
     inventaire et métriques (`CASE-ARCH-01`..`12` et `CASE-ARCH-23`..`34`)
     tournent via des fichiers `case-arch-<nn>.test.ts` sous Vitest s'appuyant
     sur l'API du compilateur TypeScript (`typescript`, déjà dépendance de
     développement) et les règles ESLint d'`ADR-012`. La réconciliation
     `tdd/docs/signature/` (`SPEC-ARCH-10`, `CASE-ARCH-32`..`34`) et la
     production des artefacts `reports/rapport-arch.md` et
     `reports/arch-report.json` (selon `tdd/projet/README.template.md` §3) sont
     exécutées par le script dédié `npm run arch:rapport` (enchaîné dans la CI
     `ADR-012` point 14), les balises `@pendingAudit` et `@deprecated` émettant
     un `AVERTISSEMENT` non bloquant.
   - **Immutabilité (`CASE-ARCH-27`, `SPEC-ARCH-08`) :** garantie conjointement
     par `readonly` sur les paramètres/types de `server/src/domain/` et
     `shared/src/utils/` et par `Object.freeze` récursif appliqué sur les
     données d'entrée dans leurs tests unitaires Vitest.
   - **Rattachement complet :** `CASE-ARCH-13`..`19` (`SPEC-ARCH-04`/`05`) en
     intégration (`creerApplication`, arrêt propre, Zod env/GeoJSON, quota
     config `CASE-ARCH-19`) ; `CASE-ARCH-20`..`22` (`SPEC-ARCH-06`) en
     composant/Playwright ; `CASE-ARCH-35` (`SPEC-ARCH-11` AC-1) en E2E
     Playwright (smoke CI + suite démo locale Docker) ; `CASE-ARCH-36`
     (`SPEC-ARCH-11` AC-2) en audit CI/statique des licences et services à
     coût nul ; `CASE-ARCH-37` (`SPEC-ARCH-11` AC-3) en intégration
     (persistance compteur quota + `SPEC-METEO-06`/`R-07`) complétée par
     fiche manuelle de recette sous `tdd/docs/` comme `CASE-GPX-18`.

### Traçabilité CASE → test

3. **Un fichier par CASE**, dans le dossier `tests/` du workspace concerné (ou
   `e2e/`), `<domaine>` étant le code du domaine en minuscules (comme
   `tdd/tests/cases/<domaine>/`) :

   ```text
   server/tests/tests-unitaires/<domaine>/case-<dom>-<nn>.test.ts
   shared/tests/tests-unitaires/<domaine>/case-<dom>-<nn>.test.ts
   web/tests/tests-unitaires/<domaine>/case-<dom>-<nn>.test.ts
   server/tests/tests-integration/<domaine>/case-<dom>-<nn>.test.ts
   web/tests/tests-composants/<domaine>/case-<dom>-<nn>.test.tsx
   e2e/tests/<domaine>/case-<dom>-<nn>.spec.ts
   ```

   Le champ **Fichier** de chaque CASE indique le chemin retenu, donc le niveau.

4. **Nom des tests.** Chaque test commence par `test_CASE_<DOM>_<nn>_`
   (gabarit CASE). Un même CASE peut avoir plusieurs tests dans son fichier
   (par exemple `test.each` sur les quatre opérations de `CASE-AUTH-39` :
   `test_CASE_AUTH_39_acces_croise_$operation`). Un test ne vérifie qu'un seul
   CASE : pas d'assertion étrangère (revue du gabarit CASE).

5. **Script de contrôle `npm run tracabilite`.** Sans exécuter les tests, il :
   - liste les `CASE-<DOM>-<nn>.md` de `tdd/tests/cases/` ;
   - liste les fichiers de test et contrôle la présence du préfixe littéral
     `test_CASE_<DOM>_<nn>_` dans `case-<dom>-<nn>.*` (compatible `test.each`) ;
   - **échoue** si un CASE n'a pas de fichier de test, si un test cite un CASE
     qui n'existe pas, ou si un test cite un autre CASE que celui de son fichier ;
   - **signale** sans échouer les tests marqués `todo` ou `skip` ;
   - produit le tableau CASE → fichier → tests dans `tdd/docs/traceability.md`
     en préservant les colonnes `SPEC`, `REQ`, `Source` et `Commits` du gabarit
     (`tdd/docs/traceability.template.md`) ; s'il trouve les rapports JSON de
     Vitest et Playwright de la dernière exécution, il y ajoute l'état (rouge
     ou vert).

### Temps et fuseau

6. **Horloge injectée.** Le backend lit l'heure courante par un seul service,
   `Horloge` (`maintenant()`). Production : horloge système ; tests : horloge
   fixe, que le test fait avancer. Toute comparaison de temps métier passe par
   elle : fraîcheur des données, fin de blocage, expiration du lien de
   réinitialisation, planification de la collecte, purge de l'historique des
   pluies (`CASE-METEO-24`). **Jamais par `now()` de PostgreSQL**, que les tests ne peuvent pas
   piloter. Les moteurs d'`ADR-008` reçoivent déjà l'heure en entrée.
   Exception : l'expiration des sessions est gérée par `express-session` et
   `connect-pg-simple` (`ADR-004`), qui lisent l'heure système et l'horloge
   PostgreSQL (`NOW()` sur la colonne `expire`). Les tests d'intégration
   d'expiration de session avancent le temps de manière déterministe en ajustant
   la colonne `expire` en base `db-test` (via un helper de test calé sur
   `Horloge.maintenant()`), combiné à `vi.setSystemTime` côté Node/Express pour
   la date de référence et le `maxAge` du cookie (`rolling`).
7. **Fuseau forcé.** Les tests s'exécutent avec le fuseau du processus réglé sur
   UTC (configuration de Vitest). Un code qui dépend du fuseau de la machine au
   lieu d'utiliser explicitement celui de La Réunion produit alors des heures
   fausses de 4 heures, que les jeux de référence détectent.

### Sources externes simulées (`REQ-103`)

8. **Adaptateurs testés avec leur vrai code HTTP.** Un adaptateur par source
   (Open-Meteo Forecast, Open-Meteo Marine, vigilance Météo-France). Les requêtes
   sont interceptées par `msw` (mode Node), qui renvoie des réponses
   **enregistrées une fois depuis la vraie API** et versionnées dans
   `server/tests/fixtures/sources/<source>/`. Scénarios obligatoires pour chaque
   adaptateur : réponse normale, erreur 5xx, délai dépassé, réponse illisible,
   refus pour quota, réponse sans date de mise à jour (date de réception
   présentée comme telle, `SPEC-METEO-06` cas limite 6). `msw` est réglé pour
   **faire échouer** toute requête non prévue : aucun test n'atteint Internet,
   aucun quota n'est consommé.
9. **Sources simulées au-dessus des adaptateurs.** Pour la collecte, le cache, la
   fraîcheur, les moteurs et l'affichage, une `SourceSimulee` implémente
   l'interface d'`ADR-005`, avec trois commandes : répondre (données et date du
   producteur), être en panne, avoir atteint son quota.
10. **Péremption simulée par le temps, pas par des données fabriquées.** Une
    donnée périmée est une donnée reçue normalement, puis l'horloge avance
    au-delà de l'âge maximal paramétré (`ADR-003`). C'est la comparaison réelle
    de l'application qui est testée.
11. **Matrice de `REQ-103` dérivée du registre des sources.** Un test
    d'intégration parcourt le registre des sources du backend et vérifie, pour
    chaque source et pour chacun des cas « coupée » et « périmée », sur chaque
    secteur qui l'affiche : message par secteur, date de la dernière donnée,
    **aucune valeur**. L'état des sentiers entre aussi dans la matrice :
    (a) absence historique de donnée — « aucune information d'état — disponible
    par défaut » (`SPEC-REF-06` AC-4 / `CASE-REF-34`, `SPEC-TRAIL-05` cas 3 bis) ;
    (b) source coupée ou dernière information périmée sans forçage — « inconnu —
    source indisponible » ; (c) forçage administrateur `R-08` actif, qui prime et
    ne se clôt pas par l'âge maximal `REQ-115` mais par sa propre fin
    (`SPEC-METEO-06` cas limite 9).
    Une source ajoutée au registre sans scénario fait échouer ce test. Des
    tests vérifient également le recalcul de l'estimation d'appels lorsque le
    découpage change et la persistance en base du compteur quotidien de quotas
    après redémarrage (`ADR-005`).
12. **IA (`ADR-009`).** Des tests unitaires purs vérifient
    `controler(texte, faits, nomsReferentiel)` (`CASE-CALC-31`). L'API HTTP
    Ollama externe (configurée par variables d'environnement `OLLAMA_BASE_URL` /
    `OLLAMA_MODEL`) est simulée par `msw` : réponse fidèle, réponse au-delà du
    délai d'attente, erreur, réponse infidèle. Les assertions `msw` vérifient
    qu'aucune donnée de profil ni aucun `auteur`/`motif` de forçage `R-08` ne
    figure dans la requête envoyée (`CASE-CALC-32`). Dans les trois cas de
    repli, le test vérifie que le texte type est affiché et que les journaux
    de repli ne contiennent pas le contenu des `faits`, ainsi que la
    journalisation unique au démarrage lorsque `ia.active = false`.
13. **Courriel.** En intégration, transport Nodemailer en mémoire : le test lit
    le message, en extrait le lien de réinitialisation et s'appuie sur le hook
    de synchronisation déterministe de l'adaptateur SMTP (`ADR-004`) pour
    vérifier l'envoi asynchrone sans bloquer la réponse HTTP (`SPEC-AUTH-03`
    AC-2) ainsi que la capture d'erreur SMTP sans plantage. En bout en bout, le
    test lit le courriel dans Mailpit par son API HTTP.

### Base de données

14. Service `db-test` dans `docker-compose.yml`, profil `test`, **même image**
    que la base de l'application, données en `tmpfs`, port distinct. Les
    migrations SQL versionnées (`node-pg-migrate`, `ADR-002`) sont jouées une
    fois au début de la suite. Avant chaque test, les tables de données sont
    vidées (`TRUNCATE … RESTART IDENTITY CASCADE`) puis un jeu minimal est
    chargé (paramètres scalaires métier d'`ADR-003` en base — dont les tests
    d'intégration couvrent également la concurrence et le jeu figé en cours de
    calcul selon `ADR-003` point 5 — et petit référentiel de test ; les
    paramètres techniques d'exploitation `ARB-ADR-003-02` et le découpage
    GeoJSON `CASE-ARCH-17`/`18` étant testés par modification de configuration et
    redémarrage/réinstanciation de `creerApplication`). Une matrice
    d'intégration spatiale sur `db-test` couvre en outre les contrôles PostGIS
    d'`ADR-002` (`SPEC-REF-04` cas 2 contour de La Réunion, `SPEC-REF-03` cas 3
    distance point d'eau–tracé, rattachement spatial des spots et départage sur
    frontière 2D selon `SPEC-METEO-02` AC-1). Les fichiers d'intégration
    s'exécutent l'un après l'autre ; les tests unitaires, en parallèle.

### Jeux de référence (`REQ-107`)

15. Un jeu de référence est un fichier JSON :
    `server/tests/jeux-reference/<domaine>/<nom>.json`, qui contient le contexte
    complet d'entrée (`ADR-008`, point 2), le résultat attendu et la trace
    attendue, calculés à la main dans le CASE qui le cite. Pour chaque jeu, le
    test vérifie :
    - l'égalité stricte du résultat et de la trace, avant arrondi ;
    - qu'un second calcul sur le même contexte donne un résultat identique ;
    - qu'un calcul sur le même contexte, collections mélangées dans un autre
      ordre, donne le même résultat (tri imposé par `ADR-008`, point 4) ;
    - le tout sous fuseau UTC (point 7).

    Les jeux de référence couvrent également l'évaluateur d'état et de critères
    des sentiers (`SPEC-TRAIL-05` cas limites 3, 3 bis, 4, 7 et 13, `AC-9` /
    `CASE-TRAIL-53` et l'évaluateur commun `SPEC-REF-05`) ainsi que la sélection
    déterministe du trajet conseillé (`SPEC-TRAIL-07` `AC-12` / `CASE-TRAIL-54`)
    (`ADR-008`), complétés par la vérification documentaire des références
    publiques `R-05` et des dates de validation client dans
    `tdd/docs/regles-calcul.md` (`SPEC-CALC-08` `AC-4` / `CASE-CALC-36`,
    `SPEC-TRAIL-05` `AC-10` / `CASE-TRAIL-55`). Les jeux du panel pilote (La
    Possession → Mafate, Roche Écrite, Piton des Neiges) sont relus avec le
    client à la recette (`R-05`).

### Fichiers GPX (`REQ-110`)

16. Le schéma officiel GPX 1.1 (XSD publié par Topografix) est **copié dans le
    dépôt** à l'emplacement applicatif partagé **`server/assets/gpx/gpx-1.1.xsd`**
    (inclus dans l'image Docker serveur et réutilisé par les tests) : aucun
    téléchargement pendant les tests. Chaque fichier produit à partir des jeux
    de référence est validé contre ce schéma avec **`xmllint-wasm`** (libxml2
    compilé en WebAssembly, confirmé par `ADR-010`, sans module natif à
    construire dans l'image Docker). Les cas de référence couvrent l'aller
    simple et l'aller-retour, la trace longue simplifiée, les noms accentués et
    caractères spéciaux, les points sans altitude, les parcours sans point d'eau
    et les points d'eau indisponibles ou périmés (`SPEC-GPX-02`, `SPEC-GPX-03`).
    Un test soumet aussi un fichier volontairement non conforme, qui doit être
    refusé : il prouve que le validateur n'accepte pas tout, et vérifie au
    niveau service/API sur `CASE-GPX-20` (`SPEC-GPX-03` `AC-5`) qu'aucun fichier
    (même partiel) n'est remis avec un message d'erreur. D'autres tests
    d'intégration couvrent la relecture et l'annulation au téléchargement
    (`SPEC-GPX-01`/`02` cas limite 9) ainsi que le refus sur session expirée
    (`CASE-GPX-21`, `SPEC-GPX-02` `AC-10`). La date de production vient de
    l'horloge injectée (`Horloge.maintenant()`, `SPEC-GPX-02` cas limite 4) :
    un même jeu produit toujours le même fichier.
17. **Partie manuelle.** L'import sur les montres et GPS de l'équipe ne
    s'automatise pas. Il fait l'objet d'une fiche de recette par appareil
    (modèle, date, fichier importé, résultat), rangée dans `tdd/docs/`.

### Accès et sécurité (`REQ-105`, `REQ-106`, `REQ-114`)

18. **Registre des routes.** Chaque route de l'API est déclarée dans un registre
    unique, avec son niveau d'accès (`public`, `utilisateur`,
    `administrateur`) ; l'application monte ses routes **à partir** de ce
    registre. Un test d'intégration parcourt le registre et vérifie, pour chaque
    route et chaque profil (anonyme, utilisateur, utilisateur et
    administrateur), la réponse attendue : `401`, `403` ou accès. Une nouvelle
    route est couverte d'office (`REQ-106`, `R-16`). Un test vérifie aussi que le
    retrait du rôle administrateur prend effet dès la requête suivante et que
    toute requête mutante portant un en-tête `Origin` étranger est refusée par
    le middleware CSRF (`ADR-004`).
19. **Accès croisé** (`CASE-AUTH-39`, `CASE-AUTH-40`, `CASE-AUTH-41`,
    `CASE-GPX-15`). Deux comptes A et B sont remplis de **valeurs marqueurs**
    distinctes (âge, poids, taille, VMA, consentement, sports favoris
    différents). Pour chaque opération (consulter, modifier, retirer le
    consentement selon `SPEC-AUTH-05`/`08` cas limite 2, exporter, télécharger un
    tracé GPX validé selon `CASE-GPX-15` / `SPEC-GPX-02` AC-9, supprimer) faite
    avec la session de A : la réponse ne contient aucune valeur de B, et les
    données de B en base sont inchangées après l'opération. Les réponses des
    routes d'administration ne contiennent aucune valeur marqueur des profils
    (`CASE-AUTH-40`, `SPEC-AUTH-08` AC-2). Un test vérifie enfin qu'aucune route
    `/api/moi/…` du registre ne prend d'identifiant de compte en paramètre
    (cloisonnement par construction, `ADR-004`).
20. **Mots de passe et blocage** (`REQ-114`) :
    - après inscription, la valeur stockée commence par `$argon2id$` et ne
      contient pas le mot de passe ; aucune réponse de l'API (profil, export) ne
      contient ce haché ;
    - pendant inscription, connexion et réinitialisation, les journaux capturés
      en mémoire depuis le flux `pino` (configuré avec `redact` sur les champs
      sensibles, `ADR-004`) ne contiennent ni mot de passe, ni haché, ni jeton,
      ni identifiant de session (`CASE-AUTH-25`) ;
    - blocage : le seuil et la durée sont **lus dans les paramètres**, jamais
      écrits en dur dans le test ; la tentative qui suit le seuil est refusée
      même avec le bon mot de passe ; l'horloge avancée de la durée rend la
      connexion de nouveau possible ; deux clients de test (deux appareils,
      point 2) cumulent le même compteur ; pendant le blocage, les actions
      sensibles depuis une session ouverte (suppression de compte `CASE-AUTH-60`
      / `SPEC-AUTH-10` AC-6 et changement de mot de passe `CASE-AUTH-61` /
      `SPEC-AUTH-11` AC-6) sont refusées avec le message neutre d'action
      sensible même avec le bon mot de passe, tandis que les ressaisies
      erronées sur ces actions incrémentent le compteur partagé (`CASE-AUTH-62`
      / `SPEC-AUTH-10` AC-7 et `CASE-AUTH-59` / `SPEC-AUTH-11` AC-5) ; une
      connexion, un changement de mot de passe ou une réinitialisation réussis
      remettent le compteur à zéro (`CASE-AUTH-22` / `SPEC-AUTH-04` AC-3,
      `CASE-AUTH-19` / `SPEC-AUTH-03` AC-5, `CASE-AUTH-21` / `SPEC-AUTH-04`
      AC-2) ;
    - la parade contre la mesure du temps de réponse (hachage factice pour un
      identifiant inconnu, `ADR-004`) est vérifiée par un espion sur le service
      de hachage, pas par une mesure de durée, trop instable.

### Exécution

21. Commandes, depuis la racine du dépôt :
    - `npm run test:unit` — unitaires et composants, sans Docker ;
    - `npm run test:integration` — démarre `db-test`, puis lance les tests
      d'intégration (Vitest) ;
    - `npm run test:e2e` — construit et démarre les images, puis lance
      Playwright ;
    - `npm run tracabilite` — contrôle CASE ↔ test.
22. **Avant chaque fusion** sur la branche principale : unitaires, intégration
    et traçabilité au vert. Conformément à `ADR-012` (points 13 à 15), GitHub
    Actions (`.github/workflows/qualite.yml`) lance à chaque push et demande de
    fusion vers la branche principale `npm run qualite`, `gitleaks`,
    `npm run test:unit`, `npm run tracabilite` et `npm run test:integration` ;
    une vérification rouge interdit la fusion. **Bout en bout**
    (`npm run test:e2e`) : reste hors CI, exécuté avant chaque démonstration ou
    recette, et pour toute modification de l'authentification ou du frontend
    qui touche à la purge, au Service Worker ou au client HTTP.
23. **Couverture de code** mesurée (Vitest, fournisseur `v8`) pour information,
    **sans seuil** : l'indicateur suivi est « chaque CASE a son test, et il est
    vert ».

## Raisons

- **Un seul lanceur pour tout le code TypeScript.** Vitest lit la même
  configuration que Vite (`ADR-001`) et comprend TypeScript sans chaîne de
  compilation supplémentaire ; Jest en demanderait une, et le lanceur de Node.js
  laisserait le frontend sans outil. Avec trois développeurs et deux semaines,
  un outil de moins à apprendre compte.
- **Les règles d'accès vivent dans la combinaison route + session + base.** Une
  session relue en base à chaque requête, un compteur incrémenté de façon
  atomique, une suppression en cascade (`ADR-004`) : aucun de ces mécanismes
  n'est prouvé par une base simulée. D'où des tests d'intégration sur
  l'application complète et une vraie base, et le rejet de l'option B3.
- **Pas de Supertest : `fetch` suffit.** Node.js fournit `fetch` ; avec un
  utilitaire de quelques lignes pour le cookie de session, il couvre tout ce
  que Supertest apporterait ici, sans dépendance ni syntaxe de plus. Les tests
  passent en outre par une vraie connexion HTTP, comme le frontend.
- **`db-test` dans Docker Compose plutôt que Testcontainers** : même résultat,
  une dépendance de moins, et la version de l'image reste écrite à un seul
  endroit (`ADR-002`). Testcontainers reste la voie d'évolution si la suite
  ralentit.
- **Playwright parce que deux exigences sont « multi-appareils » ou « hors
  connexion ».** `SPEC-AUTH-10` AC-4 (un second appareil perd l'accès) et
  `REQ-109` (mode avion) s'écrivent directement avec ses contextes isolés et sa
  coupure réseau ; avec Cypress, ce sont des contournements.
- **Deux niveaux de simulation parce que les pannes ont deux origines.** Une
  panne réelle se manifeste dans le code HTTP (délai, erreur, réponse
  illisible) : il faut l'exercer pour chaque adaptateur (S2). Mais les dizaines
  de tests métier n'ont pas à connaître le format JSON d'Open-Meteo (S1).
  L'option S3 donne chaque avantage à son niveau.
- **Le temps est l'entrée cachée de presque toutes ces règles.** Péremption,
  blocage, lien expiré, historique des pluies : sans horloge pilotable, il
  faudrait attendre (tests lents) ou fabriquer des dates (on ne teste plus la
  comparaison). `vi.setSystemTime` ne suffit pas seul : il ne pilote pas
  PostgreSQL ; d'où l'interdiction de `now()` en SQL pour le temps métier.
- **La chaîne de traçabilité casse en silence.** Un CASE sans test ou un test
  orphelin ne se voit pas à la relecture d'un seul fichier. Un fichier par CASE
  et un petit script rendent la matrice de `traceability.md` exacte à tout
  moment.
- **« Pour chaque opération » se tient par construction.** `REQ-105` et
  `REQ-106` demandent un test par opération ; un registre de routes parcouru par
  le test rend l'oubli d'une route impossible, au lieu de dépendre d'une liste de
  tests tenue à la main.

## Conséquences acceptées

- **Docker nécessaire** pour les tests d'intégration et de bout en bout (déjà
  requis par `ADR-001`) ; les tests unitaires s'en passent.
- **La forme du backend est imposée par les tests** : `creerApplication`,
  dépendances injectées, registre des routes, registre des sources, horloge
  unique. Ces éléments sont à reporter dans les signatures
  (`tdd/docs/signature/`) avant l'implémentation.
- **Le champ « Fichier » du gabarit CASE** (`tests/tests-unitaires/…`) ne couvre
  que le niveau unitaire : chaque CASE indique le chemin de son niveau (point 3).
- **Réponses réelles à enregistrer** une fois par source (compte Météo-France
  nécessaire, `ADR-005`). Si une source change son format, les tests restent
  verts et seule l'application réelle échoue : ce risque n'est pas couvert par
  la suite normale.
- **Suite d'intégration séquentielle**, plus lente que les tests unitaires.
- **Bout en bout limité à Chromium.** Safari iOS et Firefox sont vérifiés à la
  main lors de la recette de `REQ-101` (`ADR-006`).
- **Deux outils maison à maintenir** : le script de traçabilité et le client
  de test de l'API (`creerClientTest`).
- **« Le test échoue si la règle est retirée »** (gabarit CASE) reste vérifié en
  revue, en montrant le test rouge avant le code ; aucun outil ne le garantit.
- **Partie manuelle de `REQ-110`** (import sur les appareils) hors
  automatisation, tracée par fiche de recette.
- **Dépendance à `ADR-010` et suivi réversible des arbitrages liés** :
  - `ARB-ADR-001-02` (`npm workspaces`), `ARB-ADR-004-02` (`pino` + `redact` et
    capture en mémoire `CASE-AUTH-25`), `ARB-ADR-006-01`/`06`/`07` (`GET
    /api/auth/session`, `GET /api/sante`, `Clear-Site-Data: "cache"`,
    `injectManifest`/`sw.ts`, `CSS Modules`) et `ARB-ADR-009-01` (API HTTP
    Ollama externe par variables d'env simulée par `msw`) ont été tranchés et
    sont déjà répercutés dans le présent ADR ;
  - `ARB-ADR-010-02` et `ARB-ADR-010-04` (`xmllint-wasm` confirmé, `gpx-1.1.xsd`
    placé dans `server/assets/gpx/gpx-1.1.xsd` au point 16) ont également été
    tranchés et répercutés dans `ADR-010` et dans le présent ADR ;
  - les arbitrages de recette encore ouverts (`ARB-CALC-01`..`03`,
    `ARB-TRAIL-01`..`03`, `ARB-PECHE-01`..`02`, `ARB-COMP-01`..`02`,
    `ARB-GPX-01`..`02`, `ARB-REF-03`..`06`, `ARB-AUTH-01`/`02`) peuvent ajuster
    les jeux de référence (point 15) et fiches matérielles (point 17) sans
    remettre en cause le dispositif de test.

## Ce qui nous ferait revenir dessus

- La suite d'intégration dépasse environ 5 minutes : base par fichier avec
  Testcontainers (option B2), ou transactions annulées à la fin de chaque test.
- Des tests échouent de façon intermittente (ordre, horloge, fuseau, base
  partagée) : on en cherche la cause avant toute relance ; si c'est la base
  partagée, option B2.
- Vitest ne fait pas tourner une dépendance du backend (module natif `argon2`,
  Express 5) : Jest pour le backend seul, Vitest gardé pour le frontend.
- Une source change de format sans que les tests le voient : test de contrat
  contre la vraie API, lancé à la main avant chaque démonstration, hors suite
  normale (il consomme du quota).
- La revue laisse passer des tests qui restent verts sans la règle : test de
  mutation (Stryker, gratuit) sur le module de calcul d'`ADR-008`.
- Le client de test maison grossit (gestion de plusieurs cookies, envoi de
  fichiers pour les imports `REF`, redirections) au point de coûter plus qu'une
  dépendance : Supertest (option ST).
- Les tests de composants se révèlent nécessaires au-delà du client HTTP et de
  la purge (logique d'écran complexe) : on étend le niveau composant, sans
  changer d'outil.
