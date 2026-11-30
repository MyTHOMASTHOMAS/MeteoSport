# ADR-009 — Rédaction des explications : textes types et option IA gratuite

**Statut :** proposé
**Date :** 25/11/2026
**Décidé par :** équipe projet

---

## Contexte

`REQ-009` demande d'expliquer en langage courant **pourquoi le trajet conseillé
diffère du trajet choisi** et **pourquoi les conditions sont jugées favorables
ou non**. Ces explications sont rédigées « par une IA seulement si elle est
gratuite, sinon par des textes types ». Le client a confirmé la place de l'IA
(`CR-001/Q21`, §5.2 n° 4, validé en §6) : calculs, verdict et trajet conseillé
par règles fixes ; l'IA **ne rédige que** les explications.

Ce que `SPEC-CALC-07` attend de la rédaction :

- **Contenu** (AC-1, AC-2) — la valeur du verdict, chaque critère qui pose
  problème avec sa zone (ou son sentier / commune concernée) et, pour les
  critères horaires, son heure et son passage (aller ou retour) ; les sentiers
  évités et leur motif fonctionnel (règle de sécurité déclenchée, ou fermeture
  avec sa date et mention du forçage `R-08` le cas échéant, sans jamais exposer
  ni l'auteur ni le motif administratif) ; les cas limites 3 à 10 (donnée
  manquante ou « verdict incomplet » sans rien supposer, pas de trajet conseillé,
  mention « indicatif, sentier non calibré », verdict favorable, vigilance
  majeure en premier, sentier fermé ou forçage `R-08`, trajet conseillé dans un
  autre secteur, écart avec la plage demandée en mode suggestion).
- **Fidélité** (AC-4, cas limites 1 et 2) — l'explication ne contient aucune
  valeur qui ne vienne des règles fixes ; un texte d'IA qui contredit le verdict
  ou ajoute une valeur est écarté au profit des textes types. La **méthode de
  contrôle** est laissée ouverte par la spec.
- **Disponibilité** (AC-3) — sans IA activée, ou si elle ne répond pas dans le
  **délai paramétré**, les textes types s'appliquent sans bloquer l'affichage.
- **Confidentialité** (AC-5) — aucune donnée du profil n'est transmise à l'IA ;
  hypothèse de la spec : seuls les résultats calculés (valeur du verdict,
  critères, zones, heures, sentiers) sont transmis.
- **Mention** — hypothèse de la spec : un texte rédigé par l'IA porte la mention
  discrète « texte rédigé automatiquement ».

Contraintes transverses : coût récurrent nul et aucune source payante
(`REQ-102`, `SPEC-ARCH-11` cas limite 1) ; démonstration locale sous Docker
Compose (`ADR-001`, `REQ-111`) ; aucune IA dans les calculs (`R-05`,
`SPEC-CALC-08` cas limite 1, `SPEC-TRAIL-05` AC-9, `SPEC-TRAIL-07` AC-12) ;
appuis normatifs associés de `SPEC-CALC-07` (`R-02`, `R-07`, `R-08`, `R-19`,
`REQ-021`, `REQ-103`, `REQ-115`) ; données de forme physique soumises au RGPD
(`ADR-004`) ; délai d'attente de l'IA déjà inscrit au catalogue de paramètres
(`ADR-003`) ; fin de cycle le 09/12/2026.

## Options envisagées

### Mode de rédaction

#### Option A — Textes types seuls, sans IA

| | |
|---|---|
| Ce qu'elle apporte | Déterministe et testable mot pour mot ; fidélité garantie par construction ; aucune latence ; aucune donnée transmise ; rien à installer. Conforme à `REQ-009` (« sinon par des textes types »). |
| Ce qu'elle coûte | Formulations répétitives ; chaque combinaison (vigilance, plusieurs critères, sentier fermé, autre secteur…) doit être prévue à la main. |
| Ce qu'elle rend difficile plus tard | Ajouter une IA ensuite si le code de rédaction n'a pas été isolé derrière une interface. |

#### Option B — Textes types + IA en ligne sur une offre gratuite (API d'un fournisseur)

| | |
|---|---|
| Ce qu'elle apporte | Modèles performants, rédaction naturelle en français, réponse rapide ; aucune ressource locale. |
| Ce qu'elle coûte | Les résultats calculés quittent le poste vers un tiers ; les conditions des offres gratuites autorisent souvent la réutilisation des données envoyées ; clé d'API à créer et à protéger ; dépendance au réseau. |
| Ce qu'elle rend difficile plus tard | Garantir le coût nul dans la durée : quotas et conditions d'une offre gratuite changent sans préavis, et l'offre peut devenir payante (`REQ-102`). |

#### Option C — Textes types + connexion par variables d'environnement à une API Ollama externe (sans modèle géré dans le projet)

| | |
|---|---|
| Ce qu'elle apporte | Gratuit sans quota sur une instance Ollama locale/externe déjà fournie par l'utilisateur ; **aucun modèle ni conteneur d'inférence géré ou téléchargé dans le projet** ; si l'URL Ollama pointe sur le poste, aucune donnée ne quitte le poste (AC-5 et RGPD tenus). |
| Ce qu'elle coûte | Suppose qu'une instance Ollama (et son modèle) soit démarrée séparément hors du dépôt si l'option est activée ; sur processeur sans carte graphique, la rédaction peut dépasser le délai paramétré et basculer sur les textes types. |
| Ce qu'elle rend difficile plus tard | Rien : changer de modèle ou d'adresse se fait uniquement par variables d'environnement (`OLLAMA_BASE_URL`, `OLLAMA_MODEL`), sans modifier le code ni l'infrastructure du projet. |

### Contrôle de fidélité d'un texte d'IA

#### Option F1 — Contrôle mécanique à partir des faits calculés

| | |
|---|---|
| Ce qu'elle apporte | Déterministe et testable unitairement ; rapide ; vérifie la présence des éléments obligatoires et l'absence de toute valeur étrangère. |
| Ce qu'elle coûte | Ne détecte pas toutes les contradictions de sens (une négation mal placée, une tournure ambiguë). |
| Ce qu'elle rend difficile plus tard | Accepter des reformulations très libres (ex. « en fin de matinée » pour 11h00), refusées par le contrôle. |

#### Option F2 — Second appel à l'IA comme juge du premier texte

| | |
|---|---|
| Ce qu'elle apporte | Peut repérer des contradictions de sens. |
| Ce qu'elle coûte | Double la latence ; le juge est lui-même non déterministe et faillible ; le contrôle ne se teste pas de manière reproductible. |
| Ce qu'elle rend difficile plus tard | Prouver en recette qu'un texte infidèle est toujours écarté. |

## Décision

Nous retenons les **textes types comme socle livré et toujours disponible**
(option A), et une **connexion optionnelle à une API Ollama externe pilotée par
variables d'environnement, désactivée par défaut et sans aucun modèle géré
dans le projet** (option C adaptée), dont chaque texte passe un **contrôle
mécanique de fidélité** (option F1) avant d'être affiché.

### Faits d'explication

1. **Une structure unique en entrée.** Les moteurs de calcul (`ADR-008`,
   `server/src/domain/`) produisent, en plus de leurs résultats, un objet
   **faits d'explication** typé dans `server/src/types/` (`SPEC-ARCH-01` à
   `SPEC-ARCH-04`) : valeur du verdict (et mention « verdict incomplet » le cas
   échéant, `SPEC-CALC-07` cas limite 3) ; critères qui posent problème
   (critère, zone ou sentier / commune concernée, heure, passage aller ou
   retour, valeur prévue, seuil franchi) ; critères non évaluables et donnée
   manquante ; vigilance officielle ; sentiers évités avec leur motif
   fonctionnel (règle déclenchée, ou fermeture et sa date, avec mention du
   forçage `R-08` et de sa date le cas échéant) et l'heure de passage concernée ;
   changement de secteur ; écart avec la plage demandée en mode suggestion
   (`SPEC-CALC-07` cas limite 10, `SPEC-TRAIL-07` cas limite 11) ; mention
   « indicatif, sentier non calibré ».
2. **Aucune donnée du profil par construction.** Le type de cette structure ne
   contient ni âge, ni poids, ni taille, ni VMA, ni identifiant de compte, ni
   coordonnées saisies, ni l'`auteur` ou le `motif` administratif enregistrés au
   titre de `R-08` (`SPEC-TRAIL-05` AC-2/AC-7, `SPEC-ADMIN-02` AC-5, `ADR-008`) :
   seulement des valeurs calculées et des noms du référentiel (sentiers, zones,
   communes). C'est **la seule entrée** métier du rédacteur IA ; l'adaptateur ne
   reçoit aucune donnée hors de ce périmètre (AC-5, `CASE-CALC-32`).

### Textes types (socle)

3. **Fonction pure** `rediger(faits) → texte` (dans un module dédié sous
   `server/src/services/explications/`, hors `server/src/domain/` selon
   `SPEC-ARCH-02` et `ADR-012`), sans effet de bord : mêmes faits, même texte.
   Les gabarits de phrases sont déclarés statiquement dans `server/src/config/`
   (zéro I/O disque, en français, relus en revue de code et testés au mot près
   sous Vitest) ; ils ne sont pas modifiables depuis l'espace d'administration.
4. **Ordre fixe** : vigilance majeure d'abord (cas limite 7), puis valeur du
   verdict (et mention « verdict incomplet » le cas échéant, cas limite 3),
   critères en cause par heure croissante, données manquantes, sentiers évités et
   motif fonctionnel (règle ou fermeture/forçage `R-08` datés), changement de
   secteur, écart avec la plage demandée en mode suggestion (cas limite 10),
   mention « indicatif, sentier non calibré ». Chaque cas limite 3 à 10 de
   `SPEC-CALC-07` a sa phrase type.

### Option IA (API Ollama externe, aucun modèle géré dans le projet)

5. **Service externe uniquement (aucun conteneur ni modèle dans le dépôt).** Le
   projet **ne gère, ne télécharge et n'embarque aucun modèle ni serveur
   d'inférence dans `docker-compose.yml`**. Lorsque l'option est activée, le
   backend appelle simplement l'API HTTP d'une instance **Ollama** externe déjà
   disponible (locale sur l'hôte ou réseau privé), configurée uniquement par
   variables d'environnement. Si aucune instance Ollama n'est configurée ou
   joignable, l'application fonctionne sans erreur grâce au repli immédiat sur
   les textes types (`SPEC-ARCH-11` cas limite 1).
6. **Paramètres techniques (hors UI administrateur et hors base `ADR-003`).**
   Tous les réglages IA relèvent des **variables d'environnement** validées par
   `Zod` au démarrage (`SPEC-ARCH-05`, `server/src/config/` + `server/src/libs/`) :
   - `IA_ACTIVE` (`ia.active`, booléen, **`false` par défaut**) ;
   - `IA_DELAI_ATTENTE` (`ia.delai_attente`, entier positif en ms, valeur
     provisoire **`4 000 ms`**) ;
   - `OLLAMA_BASE_URL` (URL de base de l'API Ollama, requise ou validée si
     `IA_ACTIVE=true`) ;
   - `OLLAMA_MODEL` (identifiant du modèle Ollama cible choisi par l'opérateur,
     requis si `IA_ACTIVE=true`).
7. **Requête.** L'IA reçoit les faits d'explication **et le texte type déjà
   rédigé** — exclusivement dérivé de ces mêmes faits d'explication (aucun champ
   du profil, aucun `auteur` ni `motif` administratif `R-08`, conformément à
   `AC-5`) — avec la consigne de le reformuler en langage courant sans ajouter
   ni retirer d'information. Température minimale, longueur de réponse bornée.
8. **Ordre d'exécution et placement Double DAG (`SPEC-ARCH-01` à `04`, `08`).**
   Le port abstrait du fournisseur optionnel d'explications IA (comme le type
   `FaitsExplication`) est déclaré dans `server/src/types/` ; l'adaptateur HTTP
   vers le serveur d'inférence local réside dans `server/src/libs/` et valide la
   réponse JSON reçue en `unknown` par schéma `Zod` (`SPEC-ARCH-08`,
   `ADR-012`) ; l'orchestration réside dans `server/src/services/` (assemblée
   uniquement dans le Composition Root `server/src/index.ts`) avec journaliseur
   injecté (`ADR-004`, `ADR-012`), et `server/src/domain/` n'importe jamais ce
   module (`SPEC-ARCH-02`, `ADR-008`, `ADR-012`). Le texte type est toujours
   rédigé en premier. Si l'IA est active, elle est appelée avec le délai
   paramétré ; à expiration, en cas d'erreur ou de rejet par le contrôle, le
   texte type est renvoyé. La réponse de l'API n'attend jamais plus que ce
   délai (AC-3).

### Contrôle de fidélité

9. **Fonction pure** `controler(texte, faits, nomsReferentiel) → accepté | rejeté(motif)`
   (placée avec `rediger` dans `server/src/services/explications/`, hors
   `server/src/domain/`, où `nomsReferentiel` reçoit explicitement les noms des
   sentiers et zones chargés par `server/src/services/`). Le texte est rejeté
   si :
   - le libellé de la valeur du verdict est absent, ou un autre libellé de
     verdict apparaît (cas limite 1) ;
   - un critère, une zone (ou un sentier / commune concernée), une heure, un
     passage (aller ou retour), un sentier évité, une fermeture avec sa date,
     une mention du forçage `R-08` et sa date, ou une mention obligatoire
     présente dans les faits (« indicatif, sentier non calibré », « verdict
     incomplet ») est absent (cas limites 1, 3, 5 et 8, AC-1, AC-2) ;
   - un nombre ou une date du texte (valeur, seuil, heure, date de fermeture ou
     de forçage `R-08`, quantité, durée) n'appartient pas à l'ensemble des
     nombres et dates des faits, après normalisation des formats d'heures et de
     dates (10h00, 10 h, formats de dates…) (cas limite 2, AC-4) ;
   - un sentier ou une zone du référentiel cité n'est pas dans les faits ;
   - la longueur sort des bornes fixées (`MIN_CHARS` à `MAX_CHARS`, bornes
     techniques statiques proportionnées au texte type de référence, par ex.
     `[40, max(600, 2 × longueur(texteType))]`).
10. **Affichage et journalisation.** Un texte accepté porte la mention « texte
    rédigé automatiquement ». L'état `ia.active = false` est journalisé **une
    seule fois au démarrage** (sans bruit à chaque requête nominale) ; lorsque
    `ia.active = true`, chaque repli d'exécution sur les textes types est
    journalisé avec son motif (délai dépassé, erreur, contrôle et règle en
    échec), sans le contenu des faits.

## Raisons

- **Les textes types sont exigés de toute façon.** `REQ-009` et AC-3 imposent un
  repli toujours disponible : ce socle est obligatoire, l'IA ne peut être qu'un
  complément. Le livrer d'abord garantit `REQ-009` à la démonstration, quel que
  soit l'état de l'option.
- **Local plutôt qu'en ligne (C contre B).** Les critères décisifs sont `REQ-102`
  et AC-5. Une offre gratuite en ligne ne garantit pas le coût nul dans la durée
  et fait sortir des données d'usage vers un tiers dont les conditions
  autorisent souvent la réutilisation ; un modèle local est gratuit sans quota et
  ne transmet rien hors du poste, ce qui rend AC-5 vrai par l'architecture et pas
  seulement par le contenu de la requête.
- **Faits d'explication typés.** Construire l'explication à partir d'une
  structure dédiée, sans champ du profil, rend AC-5 vérifiable par un test sur le
  type et sur la requête envoyée (`CASE-CALC-32`), et sépare nettement les
  calculs (`ADR-008`) de la rédaction (`SPEC-CALC-08` cas limite 1).
- **Reformuler le texte type plutôt que rédiger librement.** L'IA part d'un
  texte déjà exact : la tâche est plus simple pour un petit modèle, et l'écart
  avec les faits reste faible, ce qui limite les rejets.
- **Contrôle mécanique (F1 contre F2).** La recette doit prouver qu'un texte
  infidèle est écarté (cas limites 1 et 2, AC-4, `CASE-CALC-31`) : seul un
  contrôle déterministe se teste de façon reproductible. Un juge IA doublerait
  la latence sans garantie.
- **Désactivée par défaut.** La démonstration ne dépend ni des ressources du
  poste ni du téléchargement d'un modèle ; l'équipe active l'option une fois la
  latence mesurée.

## Conséquences acceptées

- **Gabarits à écrire et à tester** pour chaque cas de `SPEC-CALC-07` ; les
  textes types ont des tests au mot près (`CASE-CALC-28` à `CASE-CALC-30`), et
  le contrôle mécanique de fidélité comme l'étanchéité de la requête IA sont
  vérifiés par `CASE-CALC-31` et `CASE-CALC-32`.
- **Contradictions de sens non toutes détectées.** Le contrôle F1 vérifie
  présences et valeurs, pas le sens de chaque phrase (une négation peut passer).
  Le risque est limité par la reformulation d'un texte exact et une température
  minimale ; il est assumé tant que les textes d'IA portent la mention
  « texte rédigé automatiquement ».
- **Contrôle strict, rejets possibles.** Une reformulation correcte mais libre
  (« fin de matinée » pour 11h00) est rejetée : on préfère un texte type à un
  texte invérifiable.
- **Latence et ressources.** Aucune ressource GPU/RAM ni stockage de modèle
  n'est imposé au projet ou à Docker Compose. Si l'instance Ollama configurée
  par l'opérateur est lente ou absente, le délai paramétré protège la latence et
  bascule sur les textes types, ce qui reste conforme.
- **Heures de passage transmises.** Elles dérivent du profil (VMA) mais sont un
  résultat calculé, transmis conformément à l'hypothèse de `SPEC-CALC-07` ; le
  profil lui-même ne l'est jamais. Le traitement reste sur le poste ou le réseau
  maîtrisé par l'opérateur lorsque `OLLAMA_BASE_URL` y pointe.
- **Écart de distance ou de durée en mode suggestion.** L'écart entre la plage
  demandée et le trajet conseillé (`SPEC-TRAIL-07` cas limite 11) est couvert
  par `SPEC-CALC-07` (cas limite 10, AC-2 / `CASE-CALC-29`) via les faits
  d'explication produits par `ADR-008`.
- **Paramètres techniques IA (hors UI admin `ADR-003`).** `ia.active`,
  `ia.delai_attente`, `OLLAMA_BASE_URL` et `OLLAMA_MODEL` sont configurés par
  variables d'environnement validées par `Zod` au démarrage (`SPEC-ARCH-05`).
- **Dépendances** : faits d'explication produits par les moteurs de calcul
  (`ADR-008` dans `server/src/domain/`) ; structuration en Double DAG
  (`ADR-001`, `SPEC-ARCH-01` à `04`/`08`) ; validation Zod en `unknown` sur la
  réponse Ollama et les variables d'environnement, journaliseur unique `pino`
  sans `console` et interdiction d'import du module IA depuis `server/src/domain/`
  (`ADR-012`) ; séparation paramètres techniques vs métier (`ADR-003`) ; tests
  unitaires, d'intégration et simulation de l'API Ollama lente, en erreur ou
  infidèle via `msw` (`ADR-011` — couverture à compléter sur `CASE-CALC-28` à
  `CASE-CALC-32`, dont `CASE-CALC-31` fidélité / `controler`, `CASE-CALC-32`
  absence de champs profil dans la requête Ollama et vérification de l'absence
  du contenu des `faits` dans les journaux de repli) ; données personnelles et
  journaliseur structuré (`ADR-004`).

## Ce qui nous ferait revenir dessus

- L'instance Ollama configurée dépasse le délai pour la majorité des demandes,
  ou ses textes sont majoritairement rejetés par le contrôle : on conserve
  `IA_ACTIVE=false` (textes types seuls, option A).
- Le client juge les textes types suffisants à la recette : même conséquence.
- Un texte d'IA accepté par le contrôle se révèle contraire aux résultats : on
  renforce le contrôle (liste de formulations interdites, négations autour des
  critères) ou on laisse `IA_ACTIVE=false`.
- Une mise en ligne de l'application est décidée : vérifier que `OLLAMA_BASE_URL`
  reste un service gratuit/auto-hébergé maîtrisé (`REQ-102`, `AC-5`), ou
  revenir aux textes types seuls (option A).
