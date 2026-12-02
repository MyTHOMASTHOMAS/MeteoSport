# Les ADR de MeteoSport, expliqués simplement

> Version vulgarisée des ADR 001 à 012 (`tdd/docs/adr/`), **à jour au 02/12/2026**
> (arbitrages du 30/11, specs `SPEC-ARCH`, dernière mise à jour d'ADR-008).
> Ce document **ne remplace pas** les ADR : en cas de doute, c'est l'ADR qui fait foi.
>
> **Statuts :** ADR-010 et ADR-012 sont **acceptés** ; les autres sont encore **proposés**.

---

## C'est quoi un ADR ?

Un **ADR** (*Architecture Decision Record*) est une fiche qui raconte **une décision technique** :

1. **le problème** à résoudre ;
2. **les options** envisagées, avec leurs avantages et inconvénients ;
3. **le choix** retenu, et **pourquoi** ;
4. **ce qu'on accepte** en échange (les défauts du choix) ;
5. **ce qui nous ferait changer d'avis**.

L'intérêt : dans trois semaines, quand quelqu'un demandera « pourquoi on n'a pas pris X ? », la réponse est écrite.

---

## L'application en une image

```text
   📱 Téléphone (navigateur / appli installée)
        │
        ▼
 ┌──────────────────────┐        Tout tourne sur UN ordinateur,
 │  FRONTEND  (web/)    │        lancé par "docker compose up"
 │  React + Nginx       │
 │  (l'écran)           │
 └──────────┬───────────┘
            │  /api/...
            ▼
 ┌──────────────────────┐      ┌───────────────────────────┐
 │  BACKEND  (server/)  │─────▶│  Open-Meteo (météo, mer)  │  ← sources gratuites
 │  Express (Node.js)   │─────▶│  Météo-France (vigilances)│    sur Internet
 │  (le cerveau)        │      └───────────────────────────┘
 │                      │
 │  ├─ domain/ : moteurs de calcul purs (sans IA, sans I/O)
 │  ├─ routage des sentiers (graphe en mémoire)
 │  └─ génération GPX
 └───┬──────────┬───────┘
     │          │                ┌──────────────────────────────┐
     ▼          ▼                │ Ollama (IA) — HORS du projet, │
 ┌─────────┐ ┌─────────┐         │ optionnel, désactivé par      │
 │PostgreSQL│ │ Mailpit │        │ défaut, branché par variables │
 │+ PostGIS │ │ (faux   │        │ d'environnement               │
 │(mémoire) │ │ e-mails)│        └──────────────────────────────┘
 └─────────┘ └─────────┘

 shared/ : schémas Zod et types communs au frontend et au backend
```

**Deux règles d'or qui reviennent partout :**

- **0 € de coût** (`REQ-102`) : que des outils et sources gratuits.
- **Démo en local** (`REQ-111`) : pas d'hébergement, tout tourne sur un poste (`localhost`).

---

## ADR-001 — L'architecture générale et Docker

**En une phrase :** un seul dépôt découpé en **3 morceaux** (`shared`, `web`, `server`), l'écran et le cerveau tournent chacun dans un conteneur Docker, tout est en TypeScript, et **les dépendances entre dossiers suivent un sens unique**.

**Le problème :** il faut une appli mobile, démontrable sur un seul PC, sans payer, livrée vite (09/12/2026) par 3 développeurs.

**Ce qu'on a choisi :**

| Morceau | Techno | Rôle |
|---|---|---|
| `web/` | React 19 + Vite, servi par Nginx | Ce que l'utilisateur voit |
| `server/` | Express 5 (Node.js) | Les calculs, la base, les sources |
| `shared/` | Schémas Zod + types | Le « contrat » commun aux deux |

- C'est un **monorepo** géré avec **`npm workspaces`** (inclus dans Node, gratuit) : un seul `package-lock.json` à la racine, installation par `npm ci`.
- Nginx sert les pages **et** fait passer les appels `/api` au backend. Pour le navigateur, tout vient de la même adresse (ça simplifie les cookies, voir ADR-004).
- `server/src/index.ts` est le **seul point de démarrage** du backend (la « Composition Root ») : c'est lui qui assemble tout, écoute le port et gère l'arrêt propre.

### Le « Double DAG » : les dépendances à sens unique

**Analogie :** un immeuble où l'on peut descendre l'escalier mais jamais le remonter.

**Étage 1 — entre les 3 morceaux :**

```text
        shared/
        ↙     ↘
     web/  ✗  server/     (web et server ne se parlent jamais directement)
```

**Étage 2 — à l'intérieur du backend**, chaque dossier n'importe que ceux « au-dessus » de lui :

```text
types/ → utils/ → domain/ | libs/ | config/  → services/ → controllers/ | middlewares/ → routes/ → index.ts
                  (calcul    (accès     (Zod,
                   pur)      base,      valeurs
                             réseau,    statiques)
                             fichiers)
```

- `domain/` = calcul pur, **aucun accès** à la base, au réseau, aux fichiers.
- `libs/` = les seuls qui touchent au « monde extérieur ».
- `services/` = le chef d'orchestre qui assemble le tout.

Le frontend (`web/src/`) suit le même principe avec ses propres couches. Ces règles sont **vérifiées automatiquement** (ADR-011 et ADR-012).

**Pourquoi Docker ?** Un conteneur, c'est une boîte qui contient le programme **et tout ce dont il a besoin**. Résultat : ça marche pareil sur les 3 PC de l'équipe et sur le PC de démo. Une seule commande : `docker compose up --build`.

**Ce qu'on accepte :** il faut Docker installé partout (version gratuite) ; respecter le sens des dépendances demande de la discipline (heureusement outillée).

**Plan B :** si Docker ne marche pas sur le PC de démo, on lance les programmes « à la main » (avec PostgreSQL et Mailpit installés localement).

---

## ADR-002 — La base de données

**En une phrase :** une seule base, **PostgreSQL avec l'extension PostGIS**, qui sait stocker des comptes **et** des formes géographiques avec altitude ; on lui parle en **SQL direct**.

**Le problème :** on stocke trois sortes de choses très différentes :

1. des **données classiques** (comptes, profils, alertes, forçages, paramètres) ;
2. des **formes géographiques en 3D** (tracés de sentiers avec altitude, zones météo, points d'eau, spots) ;
3. des **séries dans le temps** (prévisions et pluie par zone et par heure).

**Ce qu'on a choisi :**

- **PostgreSQL + PostGIS** (PostGIS = extension qui ajoute des fonctions de géographie toutes faites).
- **SQL direct avec le pilote `pg`** (pas d'ORM, qui gère mal les types géographiques).
- **Migrations SQL versionnées avec `node-pg-migrate`** : chaque évolution du schéma est un fichier numéroté dans le dépôt.

**Qui fait quoi, entre la base et le code :**

| PostGIS (dans `libs/`) | Le code pur (dans `domain/`) |
|---|---|
| Vérifier qu'un élément importé est bien à La Réunion | Vérifier au démarrage que deux zones météo ne se chevauchent pas |
| Vérifier qu'un point d'eau est proche de son sentier | Découper les sentiers par zone météo (en mémoire, à chaque démarrage) |
| Trouver la zone météo d'un spot de pêche | |

**Règles à retenir :**

- **La base « stocke et retrouve », elle ne « décide » pas.** Les règles métier restent dans le code (ADR-008).
- **Un import ne supprime jamais un élément pour le recréer** : il le met à jour, sinon on perdrait ses alertes et forçages.
- **Pas de retrait de sentier en V1.** Un sentier absent d'un nouveau fichier reste tel quel (signalé au compte rendu). Pour fermer durablement un sentier : forçage admin « fermé » sans limite.
- **Point pile sur la frontière de deux zones** : il va dans la zone dont l'identifiant vient **en premier par ordre alphabétique**. Toujours le même résultat.
- **Forçages et alertes** ont une date de fin (`expire_le`, vide = sans limite) et une date de retrait (`retire_le`). Actif = pas retiré **et** pas expiré.
- **Admin supprimé** : ses forçages restent, l'auteur devient « compte supprimé ».
- **Contour de La Réunion** : un fichier GeoJSON libre (IGN ou OSM) **figé dans le dépôt**, sans appel réseau.
- **Alias en conflit entre deux imports** : on refuse seulement le nouvel alias, l'ancien reste.
- **Le compteur de quotas des sources** est stocké en base, pour survivre à un redémarrage.
- Les zones météo ne sont pas liées par clé étrangère : si une zone disparaît, l'appli démarre quand même et le signale.

---

## ADR-003 — Les paramètres réglables

**En une phrase :** **trois endroits** pour les réglages : la **base** pour les valeurs métier (modifiables par l'admin), un **fichier GeoJSON** pour les zones météo, et des **variables d'environnement** pour les réglages techniques.

**Le problème :** le CDC exige que certaines valeurs changent **sans toucher au code** (paliers VMA, valeurs par défaut, seuils, âge max des données, découpage météo…). Mais tout n'a pas à être entre les mains du client.

**Ce qu'on a choisi :**

| Quoi | Où | Qui modifie | Prise d'effet |
|---|---|---|---|
| **Valeurs métier** : paliers VMA ↔ durées cibles, valeurs par défaut du profil, seuil d'équivalence trail/pêche, âges max des données, fenêtre des pluies récentes, distance max point d'eau, plafond et tolérances GPX, durée de conservation des pluies | Table en base | **L'admin**, dans l'espace admin | Tout de suite |
| **Découpage météo** (des formes sur la carte) | Fichier GeoJSON dans le dépôt | L'équipe | Au redémarrage |
| **Réglages techniques** : blocage de connexion, durées de session et de lien, serveur mail, quotas des sources, fonds de carte, routage, IA | Variables d'environnement, vérifiées par Zod | L'équipe | Au redémarrage |

**Valeurs techniques provisoires (à valider en recette) :** 5 échecs → blocage 15 min ; mot de passe ≥ 8 caractères ; session 7 jours d'inactivité ; lien de réinitialisation 30 min ; IA désactivée, délai 4 s ; marge de quota ~10 %.

**Garde-fous :**

- chaque paramètre métier a des **bornes** et des **contrôles croisés** (ex. paliers VMA croissants, sans trou, en face des durées cibles) : une valeur absurde est refusée ;
- chaque modification est **historisée** (qui, quand, ancienne/nouvelle valeur, motif) ;
- un calcul en cours garde les valeurs lues **au début** du calcul ;
- deux zones météo qui se chevauchent, ou une plage d'altitude inversée → **l'appli refuse de démarrer** ;
- une zone citée par un spot a disparu → l'appli démarre, mais **signale** le problème (journal + rapport).

**⚠️ Point sensible :** le CDC limite l'admin à l'état des sentiers et aux alertes. Lui donner accès aux paramètres métier est un **choix assumé de l'équipe de développement**, hors CDC, tracé dans cet ADR. Une spec dédiée (`SPEC-ADMIN-05`) est à écrire. Les réglages techniques (sécurité, quotas…), eux, restent **hors de portée de l'admin**.

---

## ADR-004 — Connexion, sécurité et RGPD

**En une phrase :** la connexion se fait par **session côté serveur** (un ticket dans un cookie), les mots de passe sont **hachés en Argon2id**, et un utilisateur ne peut **techniquement** voir que ses propres données.

### Sessions : pourquoi pas des JWT ?

**Analogie :** une session serveur, c'est un **ticket de vestiaire**. Le cookie contient juste un numéro ; la liste des tickets valides est au guichet (la base). Pour annuler un ticket, on le raye de la liste → effet immédiat.

Un JWT, c'est un **badge autonome** : il est valable jusqu'à sa date d'expiration, même si on veut l'annuler.

Or la spec exige : **quand on supprime son compte, tous les autres appareils sont déconnectés dès leur prochaine action.** Avec des sessions serveur, c'est naturel. Avec des JWT, il faudrait rajouter… une liste en base. Donc autant faire des sessions.

**Détails clés :**

- à **chaque requête**, le backend relit le compte en base. Compte supprimé → `401`. Pas le bon rôle → `403` ;
- au démarrage, l'appli demande `GET /api/auth/session` : réponse « connecté ou pas », **sans erreur** pour un visiteur ;
- la session garde aussi le tracé GPX validé (ADR-010).

### Mots de passe

- **Argon2id** : algorithme de hachage recommandé, volontairement lent pour décourager le cassage.
- **Robustesse minimale** : 8 caractères (provisoire).
- **Blocage** après 5 échecs pendant 15 min (provisoire, réglage technique), compteur **porté par le compte** (tous appareils confondus).
- **Message neutre** pour tout refus de connexion (« identifiants incorrects »), pour ne pas révéler si un compte existe. Un **autre message neutre** pour les actions sensibles en session (supprimer son compte, changer de mot de passe).
- Astuce : même pour un identifiant inconnu, on calcule un faux hachage, sinon le temps de réponse trahirait l'existence du compte.
- Le blocage **ne déconnecte pas** les sessions déjà ouvertes.
- **Journaux** : bibliothèque **`pino`** avec masquage automatique (`redact`) des mots de passe, jetons, cookies…

### Mot de passe oublié

Lien à usage unique, valable 30 min. Pour la démo, les e-mails partent vers **Mailpit** : un **faux serveur de mail** qui affiche les messages dans une page web locale. Rien ne sort du PC, mais le code est le même qu'en vrai.

### Qui voit quoi

- Les routes perso sont du type `/api/moi/profil` : **aucun identifiant de compte dans l'URL**, c'est toujours le compte de la session. Impossible de « taper le numéro d'un autre ».
- L'espace admin **n'a aucune route** vers les données perso. L'admin ne peut pas les voir, pas parce qu'on les cache, mais parce que la porte n'existe pas.
- Un compte peut être **utilisateur ET admin** (le client est les deux).
- Le rôle admin est donné **en ligne de commande par l'équipe**, jamais depuis l'interface.
- Un compte admin **ne peut pas se supprimer** depuis l'interface (`403`) : l'équipe retire d'abord le rôle.

### Nettoyage du navigateur

À la déconnexion, à la suppression du compte, ou sur une session invalide, le serveur envoie `Clear-Site-Data: "cache"` (**seulement « cache »**, pour ne pas casser l'appli installée — voir ADR-006). Le reste est nettoyé par le code du frontend.

### RGPD

- **Export** des données perso en **JSON**, construit champ par champ (jamais le mot de passe).
- Retrait du consentement / suppression du compte = **effacement réel**, pas un simple « masqué ».

### Démo et essais sur téléphone

- **Démo client : sur `localhost`** → rien à régler, le navigateur le considère comme sûr.
- **Essais équipe sur téléphone** (réseau local, HTTP) → il faut régler le navigateur du téléphone pour qu'il considère l'adresse du PC comme sûre (ou passer en HTTPS avec `mkcert`). Sinon, pas d'installation de l'appli ni d'écran hors connexion.

---

## ADR-005 — Les sources de données externes

**En une phrase :** **Open-Meteo** pour la météo et la mer, **Météo-France** pour les vigilances, le reste calculé ou importé ; un **robot** interroge les sources à heure fixe et remplit un **cache** en base.

**Le catalogue** (à faire valider par le client, `REQ-113`, dans `tdd/docs/catalogue-sources.md`) :

| Donnée | Source | Remarque |
|---|---|---|
| Prévisions horaires 3 jours (pluie, vent, température, UV, soleil) | Open-Meteo Forecast | Gratuit, sans clé, mais modèles globaux (peu précis en montagne) |
| Vent côtier sur un spot | Open-Meteo Forecast, zone du spot | Pas dans l'API Marine |
| Vigilances officielles | Météo-France, flux départemental `974` | Compte + clé ; une seule requête pour toute l'île |
| Houle | Open-Meteo Marine | Précision limitée près des côtes |
| Marée | Open-Meteo Marine | **Estimation** : on n'utilise que la tendance (monte / descend / étale) |
| Solunaire (lune, soleil) | Calcul local (bibliothèque `suncalc`) | Aucun appel, aucune panne possible |
| État des sentiers | Saisie de l'admin | Pas d'API ONF utilisable |
| Points d'eau | OpenStreetMap, importé | Avec sa date d'extraction |
| Tracés, altitudes | IGN / OpenStreetMap, importés | |
| Contour de La Réunion | Fichier figé dans le dépôt | |
| Historique des pluies | Dernière prévision reçue pour chaque heure passée | Pas de source gratuite d'observations |

**Pourquoi pas AROME (Météo-France, plus précis) ?** Format de fichier compliqué (GRIB2), quotas inconnus, plateforme instable : trop risqué pour le délai.

**Comment ça tourne :**

- **Collecte planifiée** : le backend interroge chaque source à son rythme, **même si personne n'utilise l'appli**. Les écrans lisent seulement le cache.
  → Pourquoi ? Pour ne jamais avoir de « trous » dans l'historique des pluies, et pour maîtriser les quotas.
- **Fraîcheur** : chaque donnée a sa date. Trop vieille → message « donnée indisponible », **jamais de valeur inventée**.
- **Quotas** : un compteur d'appels par jour, **stocké en base**, avec une marge de sécurité.

| Source | Rythme | Appels/jour (40 zones, 30 spots) |
|---|---|---|
| Open-Meteo Forecast | toutes les heures, par zone | 960 |
| Open-Meteo Marine | toutes les heures, par spot | 720 |
| Météo-France Vigilance | toutes les 15 min, pour toute l'île | 96 |

Total Open-Meteo : 1 680 appels/jour, **moins de 20 %** du quota gratuit.

**À dire au client :** la météo en montagne sera approximative, la marée est une estimation, l'historique des pluies vient de prévisions, et les vigilances sont départementales (pas par commune).

---

## ADR-006 — L'écran, la PWA et la carte

**En une phrase :** une appli web mobile **installable**, qui **n'enregistre rien de personnel sur le téléphone**, avec une carte **Leaflet** sur fond **IGN** et des styles en **CSS Modules**.

### 1. PWA (appli installable)

Une **PWA** est un site web qu'on peut « installer » sur l'écran d'accueil comme une appli. Il faut pour ça un **Service Worker** (un petit programme qui tourne en arrière-plan dans le navigateur). Le CDC ne parle pas de « PWA » : c'est **notre** façon technique de répondre à « installable sur l'écran d'accueil ».

On utilise `vite-plugin-pwa` en mode `injectManifest` (on écrit nous-mêmes `web/src/app/sw.ts`), réglé pour ne garder en cache **que la « coquille »** (le code de l'appli, pas les données). Pourquoi ? Pour que, en mode avion, l'appli s'ouvre quand même et affiche **notre** écran « Pas de connexion » au lieu de la page d'erreur du navigateur.

⚠️ Pas de mode hors ligne : sur le terrain, c'est le fichier GPX qui prend le relais.

### 2. Données perso sur le téléphone : rien

**Idée :** la meilleure purge, c'est quand il n'y a rien à purger.

- Profil, classement, consentement vivent **uniquement en mémoire** de la page (rechargés depuis l'API à chaque ouverture, après vérification de la session).
- **Interdit** de les mettre dans `localStorage`, `sessionStorage`, IndexedDB… et pas de bibliothèque de cache de requêtes. Le lint (ADR-012) bloque les appels directs.
- Une fonction `purgerDonneesLocales()` vérifie et nettoie quand même, par sécurité : à la déconnexion, à la suppression du compte, et à toute réponse `401` d'une route protégée (**sauf** l'échec de connexion, pour laisser le message « identifiants incorrects »).

### 3. Comment l'appli sait qu'il n'y a pas de réseau

Au démarrage et au retour du réseau, l'appli appelle `GET /api/sante` (une route publique ultra-légère) :

| Résultat | Message |
|---|---|
| Aucune réponse | Écran « pas de connexion » |
| `502` / `504` (serveur arrêté) | « Service indisponible » |
| `200` | Tout va bien → on vérifie la session |

Et si une **source météo** est en panne alors que tout le reste marche → message dans le secteur concerné.

### 4. La carte

- **Leaflet** : simple, léger, parfait pour afficher quelques tracés et points. (MapLibre aurait fait de la 3D, mais trop lourd pour le délai.)
- Fond **Plan IGN** (gratuit, sans clé, licence ouverte) ; **OpenStreetMap** en secours, **uniquement pour la démo locale** (sa politique interdit l'usage public intensif). L'adresse du fond est un réglage technique.
- Les points d'eau sont toujours affichés **avec l'avertissement `R-09`** (« indicatif ») et leur date.
- L'interface affiche la mention **« Open-Meteo (CC BY 4.0) »** en plus des mentions IGN / OSM.

### 5. Le style

**CSS Modules** (fournis par Vite) : pas de dépendance, chaque composant a ses propres classes. Pas de bibliothèque de composants imposée.

---

## ADR-007 — Les sentiers et le calcul d'itinéraire

**En une phrase :** les sentiers sont importés en **GeoJSON**, transformés au démarrage en **graphe en mémoire**, et les itinéraires sont calculés par **nos propres algorithmes en TypeScript** (dans `domain/`).

### L'import

- Un fichier GeoJSON par type : sentiers, jonctions, points d'eau, parcours pilotes, spots. (**Plus de fichier « retraits »** : pas de retrait en V1.)
- Lancé **en ligne de commande par l'équipe** (script dans `server/src/scripts/`).
- Chaque élément est vérifié (champs obligatoires dont la cotation, altitude partout, à La Réunion, point d'eau proche du tracé…). Un élément invalide est refusé avec un motif, **sans bloquer les autres**.
- Longueur et dénivelé sont **calculés**, jamais lus dans le fichier.
- Après un import → **redémarrage** du backend.

### Le graphe

**Analogie :** un plan de métro.

- **Stations (nœuds)** = jonctions + extrémités de sentiers.
- **Lignes (arêtes)** = morceaux de sentier entre deux stations.

**Règle importante :** deux sentiers qui se croisent **sans jonction déclarée** ne communiquent pas (ex. un pont au-dessus d'une ravine). Les jonctions sont donc **déclarées à la main** dans l'import.

### Pourquoi nos propres algorithmes ?

- On ne doit router **que sur nos sentiers officiels** (`R-01`) → un moteur comme OSRM route sur OpenStreetMap, inutile ici.
- Nos contraintes sont spéciales (dénivelé max cumulé, difficulté max, recherche par distance) → aucun outil ne les fournit tout prêt.
- Le réseau est petit (quelques centaines de tronçons) → calcul instantané.
- Testable sans base de données.

### Ce que le moteur sait faire

| Besoin | Comment |
|---|---|
| Trajet choisi | Plus court chemin qui respecte dénivelé et difficulté max. En **aller-retour** : distance × 2, et le dénivelé à respecter = montée de l'aller + descente de l'aller (qui devient la montée du retour) |
| Aucun trajet possible | On relance par étapes (connexité seule, difficulté seule, dénivelé seul) pour dire **quelle contrainte bloque** et le dénivelé minimal nécessaire, puis on propose un parcours proche |
| Suggestion par distance / niveau | On explore les chemins possibles (avec un plafond) et on garde le plus proche du milieu de la plage. Si rien ne tombe dedans → la trace la plus proche au-dessus |
| Trajet conseillé | Pas de recherche libre : on évalue les **3 parcours pilotes** (sans variantes), départagés par verdict, puis absence d'alerte, puis proximité du départ |
| Ajustement par l'utilisateur | Accepté s'il reste continu sur le référentiel ; s'il dépasse le dénivelé ou la difficulté → simple **avertissement** |

**Météo par tronçon :** au démarrage, chaque sentier est découpé par zone météo (en mémoire). À chaque recherche, chaque morceau reçoit une heure d'entrée et de sortie (aller et retour), et un morceau long est encore découpé par créneau horaire.

**Réglages techniques** (variables d'environnement) : distance max d'un point saisi au réseau, tolérance de position d'une jonction, nombre max de chemins explorés.

---

## ADR-008 — Les moteurs de calcul

**En une phrase :** tous les calculs qui décident « sûr / pas sûr » sont des **fonctions pures** rangées dans `server/src/domain/` (mêmes entrées = même résultat), et les règles sont des **tableaux JSON** lisibles par le client.

### C'est quoi une fonction pure ?

**Analogie :** une calculatrice. Tu tapes `2 + 3`, tu obtiens `5`, toujours. Elle ne regarde pas l'heure, ne va pas sur Internet, ne lit pas la base.

Les moteurs (temps de parcours, eau/nourriture, équipement, points d'eau, état des sentiers, verdict, score pêche, comparateur) :

- **ne vont rien chercher eux-mêmes** : `services/` leur prépare un « dossier complet » (trajet, heure, météo avec dates, profil, paramètres, règles…) ;
- **n'utilisent jamais d'IA** (`R-05`) ;
- **trient** toujours les listes avant de calculer (pour ne pas dépendre de l'ordre) ;
- **n'arrondissent qu'à l'affichage**.

Résultat : on peut prouver par des tests qu'un calcul donne toujours le même résultat (`REQ-107`). **Nouveau :** cette pureté n'est plus seulement une convention, elle est **vérifiée par ESLint** (ADR-012).

### Les règles en tableaux

Au lieu d'écrire `if (pluie > 10) ...` dans le code, chaque grille (verdict, équipement, pêche, comparateur) est un **fichier JSON** :

```text
donnée : pluie horaire | agrégation : max sur le trajet | seuil : > 10 mm | résultat : "défavorable"
```

Chaque fichier porte sa **référence publique** et sa **date de validation par le client**. Le document `tdd/docs/regles-calcul.md` les récapitule.

**Pourquoi ?** Le client relit et valide des **tableaux**, pas du code. Et les critères des sentiers pilotes (importés) utilisent déjà ce format : un seul évaluateur pour tout.

### Trois réponses possibles pour chaque règle

| Issue | Sens |
|---|---|
| Déclenchée | Le seuil est dépassé |
| Non déclenchée | Tout va bien |
| **Non évaluable** | Donnée manquante ou périmée → **jamais considérée comme OK** |

Exemple : une donnée manque → verdict au moins « défavorable » + mention « verdict incomplet ».

### Quelques règles importantes

**État d'un sentier :**

- un forçage admin remplace l'état reçu, mais une **fermeture** ou un critère **déclenché** désactive toujours le sentier ;
- source d'état indisponible → « inconnu — source indisponible », **sans** désactivation ;
- aucune info jamais reçue → **disponible par défaut** ;
- critère dont la zone météo a disparu → **« non évaluable », sans désactivation** (⚠️ changement : avant, on désactivait par prudence ; à confirmer en recette) ;
- l'**auteur** et le **motif** d'un forçage ne sont **jamais montrés** à l'utilisateur.

**Pêche :**

- critère **sans source gratuite** → retiré pour de bon, et signalé ;
- critère **momentanément indisponible** → exclu provisoirement, signalé, sans bloquer le classement ;
- spot sous vigilance majeure → reste dans le classement, mais **non favorable** avec alerte en tête.

**Comparateur trail / pêche :**

- les deux défavorables → **on ne recommande rien** (prime sur tout le reste) ;
- mais une activité « défavorable » **uniquement parce qu'il manque des données** ne compte pas pour ce double défavorable ;
- toutes les sources d'une activité indisponibles → elle devient « non évaluable » ;
- sinon : seuil d'équivalence, puis sports favoris de l'utilisateur.

### Qui modifie les règles ?

**L'équipe seule**, par une nouvelle version du fichier, validée par le client. L'admin ne règle que les **paramètres métier** d'ADR-003 (paliers VMA, seuils…), pas les règles elles-mêmes.

### La trace

Chaque résultat est accompagné de son **« pourquoi »** : quels critères, quelle zone, quelle heure, aller ou retour, quelles dates de données. C'est cette trace qui fournit directement les « faits » pour écrire les explications (ADR-009).

---

## ADR-009 — Les explications en français

**En une phrase :** les explications sont écrites par des **phrases types** (toujours dispo) ; une **IA Ollama externe** peut, en option, les reformuler, mais son texte est **vérifié mécaniquement** avant d'être affiché.

**Le problème :** le CDC demande d'expliquer « pourquoi ce verdict » et « pourquoi ce trajet conseillé », par une IA **si elle est gratuite**, sinon par des textes types.

**Ce qu'on a choisi :**

1. **Textes types = le socle.** Une fonction `rediger(faits) → texte` (dans `services/explications/`), toujours dans le même ordre : vigilance d'abord, puis verdict, critères, données manquantes, sentiers évités, changement de secteur, écart avec la plage demandée. Testés mot pour mot.
2. **IA = option, désactivée par défaut.** ⚠️ **Changement :** le projet **n'embarque plus aucun modèle ni conteneur d'IA**. Si on veut l'activer, on branche une instance **Ollama** déjà installée ailleurs, via 4 variables d'environnement :

   ```text
   IA_ACTIVE=false          (par défaut)
   IA_DELAI_ATTENTE=4000    (ms)
   OLLAMA_BASE_URL=...
   OLLAMA_MODEL=...
   ```

3. L'IA reçoit le texte type et doit le **reformuler** sans rien ajouter ni retirer.
4. **Contrôle de fidélité** (`controler(texte, faits, nomsReferentiel)`) : le texte de l'IA est rejeté si un critère, une zone, une heure, un passage aller/retour, une fermeture ou une mention obligatoire manque, ou si un **nombre ou une date** apparaît qui n'est pas dans les faits.
5. Si l'IA est trop lente, plante ou est rejetée → **texte type**. L'utilisateur ne voit jamais d'attente.
6. Texte IA accepté → mention « texte rédigé automatiquement ».

**Confidentialité :** l'IA ne reçoit **jamais** le profil (âge, poids, VMA…) ni l'auteur/motif d'un forçage, seulement des résultats calculés et des noms de sentiers/zones.

**Rangement :** le module d'IA ne peut **jamais** être importé depuis `domain/` (vérifié par le lint).

---

## ADR-010 — Le fichier GPX *(accepté)*

**En une phrase :** le GPX est **fabriqué par le backend à chaque téléchargement**, simplifié si trop long, et **vérifié contre le format officiel** avant d'être envoyé.

**Pourquoi c'est important :** sur le terrain, sans réseau, le GPX dans la montre est **le seul support** de l'utilisateur.

**Le parcours :**

1. **Valider un tracé** : le backend relit l'état des sentiers, le verdict et les vigilances.
   - **Confirmation explicite** demandée pour **tout tracé** dont le verdict n'est pas favorable ou sous vigilance majeure (une simple alerte ne suffit pas à la déclencher).
   - Un sentier en **état inconnu** : trajet **conseillé** → refusé et recalculé ; trajet **choisi** → avertissement, confirmable.
   - Le tracé validé est gardé **dans la session** sous forme d'un petit « instantané » (liste des tronçons, sens, critères, états au moment de la validation). Pas de géométrie copiée. Il disparaît à la déconnexion.
   - Toute modification du trajet ou des critères **efface** le tracé validé.
2. **Télécharger** : le backend relit tout et compare à l'instantané.
   - sentier devenu fermé → validation annulée, pas de fichier ;
   - verdict dégradé ou nouvelle vigilance → **nouvelle confirmation** demandée.
3. **Fabriquer** le fichier :
   - une trace continue aller (+ retour), altitudes du référentiel ;
   - les points d'eau en points de passage, avec « indicatif » dans le nom (après revérification de leur fraîcheur) ;
   - une mention d'aide (ne remplace pas les bulletins officiels) ;
   - **aucune donnée perso, aucun temps estimé** ;
   - nom du fichier nettoyé : `meteosport_<départ>_<arrivée>_<AAAA-MM-JJ>.gpx` (sans accent, sans espace).
4. **Simplifier** si trop de points (certaines montres ont une limite) : algorithme **Douglas-Peucker**, qui enlève les points « inutiles » en restant à moins de X mètres du tracé d'origine. Départ, arrivée, demi-tour et jonctions sont gardés. Si ça ne suffit pas, on relâche la tolérance : **le plafond de points gagne toujours**. En aller-retour, le point de demi-tour n'est pas dupliqué.
5. **Vérifier** le fichier contre le schéma officiel GPX 1.1 (avec **`xmllint-wasm`**, schéma rangé dans `server/assets/gpx/gpx-1.1.xsd`). Non conforme → pas de fichier, message d'erreur.

**La route de téléchargement ne prend aucun identifiant** : on télécharge toujours **son** tracé, impossible de récupérer celui d'un autre.

---

## ADR-011 — Les tests

**En une phrase :** **Vitest** pour presque tout, **Playwright** pour les tests dans un vrai navigateur, une **vraie base** pour les tests d'intégration, **un fichier de test par CASE**, et des **tests d'architecture** qui vérifient le rangement du code.

### Les 4 niveaux de tests

**Règle :** on teste au niveau **le plus bas** possible.

| Niveau | Outil | Ce qu'on teste | Exemple |
|---|---|---|---|
| Unitaire | Vitest | Une fonction seule, sans base ni réseau | Moteurs de calcul, routage, GPX, tests d'architecture |
| Intégration | Vitest + `fetch` | Le backend complet + vraie base (ou un script d'import) | Connexion, blocage, accès croisés, GPX, PostGIS |
| Composant | Vitest + Testing Library | Un bout du frontend | Le client HTTP, la purge |
| Bout en bout | Playwright | L'appli entière dans Chrome | Mode avion, 2 appareils, purge, parcours démo |

### Les tests d'architecture (`CASE-ARCH-01` à `37`)

**Nouveau.** Des tests Vitest qui lisent le code (grâce au compilateur TypeScript) pour vérifier :

- le sens des dépendances (Double DAG, ADR-001) ;
- la pureté de `domain/` et `shared/` ;
- la taille et la complexité des fichiers et fonctions (voir ADR-012) ;
- la concordance avec les **signatures** (`tdd/docs/signature/`).

`npm run arch:rapport` produit `reports/rapport-arch.md` et `reports/arch-report.json`.

### Les astuces clés

- **Horloge injectée.** Le code ne demande jamais l'heure directement : il passe par un service `Horloge`. En test, on la **fige** et on la **fait avancer** à volonté. Ex. : tester un blocage de 15 min sans attendre 15 min.
  → **Interdit** : `now()` dans les requêtes SQL et les migrations (les tests ne peuvent pas le piloter).
- **Fuseau UTC forcé** dans les tests : si du code oublie d'utiliser l'heure de La Réunion, les tests le voient (décalage de 4 h).
- **Point d'entrée testable** : `creerApplication(dependances)` (dans `routes/app.routes.ts`) construit l'appli **sans** la démarrer. Les tests lui passent de fausses dépendances (horloge, sources, mail, IA, validateur GPX…).
- **Sources simulées à deux niveaux :**
  - `msw` intercepte les vrais appels HTTP pour tester chaque adaptateur (réponse OK, erreur, délai dépassé, réponse illisible…) ;
  - au-dessus, une `SourceSimulee` toute simple pour les tests métier.
  - **Aucun test n'appelle Internet.** L'IA Ollama est simulée de la même façon.
- **Donnée périmée = on avance l'horloge**, on ne fabrique pas une fausse date.
- **État des sentiers testé dans 3 cas** : jamais d'info (disponible par défaut), source coupée (inconnu), forçage admin actif (prime).
- **Registre des routes** : chaque route de l'API est déclarée avec son niveau d'accès. Un test les parcourt **toutes** automatiquement (anonyme / utilisateur / admin). Une nouvelle route est testée d'office.
- **Accès croisé** : deux comptes A et B avec des valeurs « marqueurs » ; on vérifie que A ne voit jamais rien de B (y compris son tracé GPX).

### Traçabilité CASE → test

- Fichiers :

  ```text
  server/tests/tests-unitaires/<domaine>/case-<dom>-<nn>.test.ts
  server/tests/tests-integration/<domaine>/case-<dom>-<nn>.test.ts
  shared/tests/tests-unitaires/<domaine>/case-<dom>-<nn>.test.ts
  web/tests/tests-unitaires/<domaine>/case-<dom>-<nn>.test.ts
  web/tests/tests-composants/<domaine>/case-<dom>-<nn>.test.tsx
  e2e/tests/<domaine>/case-<dom>-<nn>.spec.ts
  ```

- Nom du test : `test_CASE_<DOM>_<nn>_...`.
- `npm run tracabilite` **échoue** si un CASE n'a pas de test ou si un test cite un CASE inexistant, et met à jour `tdd/docs/traceability.md`.

### Les commandes

```text
npm run test:unit         → unitaires + composants + CASE-ARCH (sans Docker)
npm run test:integration  → démarre la base de test, lance l'intégration
npm run test:e2e          → construit les images, lance Playwright
npm run tracabilite       → vérifie CASE ↔ test
npm run arch:rapport      → rapport d'architecture et signatures
```

**Couverture de code :** mesurée pour info, **sans seuil**. L'indicateur qui compte : « chaque CASE a son test, et il est vert ».

---

## ADR-012 — Qualité du code et barrière de fusion *(accepté)*

**En une phrase :** TypeScript en mode **strict**, **ESLint** qui fait respecter les règles des autres ADR, **Prettier** pour la mise en forme, et **GitHub Actions** qui bloque toute fusion si quelque chose est rouge.

**Le problème :** plusieurs ADR posent des règles (« pas de `Date.now()` dans les moteurs », « pas de `console.log` », « respecter le Double DAG »…) que **rien ne vérifie**, à part la relecture. Et ces erreurs **ne font échouer aucun test** (puisque les tests figent l'horloge). En plus, ni Vite, ni Vitest, ni `tsx` ne vérifient les types !

### TypeScript strict

- `strict` + `noUncheckedIndexedAccess` : `tableau[i]` est considéré comme « peut-être absent ». Ça oblige à gérer le cas « palier introuvable » ou « heure sans prévision ».
- `verbatimModuleSyntax` : les imports de types disparaissent proprement à la compilation.
- **À activer dès le début** : sur du code déjà écrit, ça ferait apparaître des centaines d'erreurs.
- `any` interdit ; tout ce qui vient de l'extérieur (requêtes, réponses d'API, résultats SQL, variables d'environnement, fichiers d'import, réponse de l'IA…) arrive en `unknown` et passe par **Zod**.

### ESLint : les règles d'architecture deviennent des erreurs

| Interdit | Où | Pourquoi |
|---|---|---|
| `Date.now()`, `new Date()` sans argument | Tout le backend sauf `Horloge` | Horloge unique (ADR-011) |
| Modules Node (`fs`, `http`…), `fetch`, `process.env`, `Math.random()`, base, IA | `server/src/domain/` et `shared/src/` | Pureté (ADR-008) |
| Importer « à contre-sens » | Les 3 workspaces | Double DAG (ADR-001) |
| `localStorage`, `fetch` direct… | Frontend, hors client HTTP et purge | Rien de perso sur le téléphone (ADR-006) |
| `console.log` | Partout sauf `e2e/` et scripts d'import | Passer par `pino` qui masque les secrets (ADR-004) |
| Promesse sans `await` | Partout | Une erreur de collecte serait perdue |
| `switch` qui oublie un cas | Partout | Ex. oublier « non évaluable » |

**Zéro avertissement** : une règle est soit une erreur, soit désactivée.
**Dérogation** : uniquement `// eslint-disable-next-line <règle> -- <raison>`.

### Règles de forme (vérifiées par les tests `CASE-ARCH`)

- fichier ≤ 300 lignes (hors commentaires de doc) ;
- fonction : ≤ 4 paramètres, complexité ≤ 10, imbrication ≤ 3 ;
- noms de fichiers en `kebab-case.<suffixe>.ts` ;
- exceptions possibles via des balises TSDoc (`@fileExemption`, `@functionExemption`, `@complexityExemption`), listées dans le rapport.

### Secrets

`.env` ignoré par Git, `.env.example` versionné. Le binaire **gitleaks** (gratuit) bloque la PR si une clé est détectée (clé Météo-France, secret de session, mot de passe de la base…).

### La barrière (GitHub Actions, à chaque PR et push sur la branche principale)

| Étape | Bloquante ? |
|---|---|
| `npm run qualite` (types + lint + format) | ✅ oui |
| gitleaks (secrets) | ✅ oui |
| Tests unitaires (dont `CASE-ARCH`) | ✅ oui |
| Traçabilité CASE ↔ test | ✅ oui |
| Rapport architecture & signatures | ✅ oui (sauf avertissements `@pendingAudit` / `@deprecated`) |
| Tests d'intégration | ✅ oui |
| Audit des dépendances | ❌ non (visible, arbitré en revue) |
| Couverture | ❌ non |

Les tests de bout en bout restent **hors CI** (lancés avant chaque démo).

### Ce qui reste à la revue humaine

- le test a bien été vu **rouge avant le code** ;
- pas de `now()` dans le SQL ni dans les migrations ;
- chaque dérogation au lint est justifiée ;
- les alertes d'audit sont traitées.

**Conseil pratique :** lance `npm run qualite` avant de pousser, c'est rapide et sans Docker.

---

## Comment les ADR s'emboîtent

```text
ADR-001  Architecture (monorepo shared/web/server, Double DAG, Docker)
   │
   ├── ADR-002  Base PostgreSQL/PostGIS ─────────┐
   │                                             │
   ├── ADR-003  Paramètres (base / GeoJSON / env)│
   │                                             │
   ├── ADR-004  Connexion / sécurité / RGPD ─────┤ sessions stockées en base
   │      │                                      │
   │      └── ADR-006  PWA, purge, carte         │
   │                                             │
   ├── ADR-005  Sources externes + cache ────────┘
   │
   ├── ADR-007  Import + graphe + routage
   │      │
   │      └── ADR-008  Moteurs de calcul purs + règles en tables
   │             │
   │             ├── ADR-009  Explications (textes types / Ollama)
   │             └── ADR-010  Fichier GPX
   │
   └── ADR-011  Tests ◀──▶ ADR-012  Qualité + barrière de fusion
```

---

## Les idées qui reviennent partout

1. **Rien d'inventé.** Donnée manquante ou périmée → on le dit, on ne remplace jamais par une valeur supposée.
2. **Sécurité « par construction ».** Plutôt que de vérifier qu'on n'accède pas aux données d'un autre, on fait en sorte que **la route n'existe pas** (`/api/moi/…`, téléchargement GPX sans identifiant, admin sans route vers les profils).
3. **Déterminisme.** Mêmes entrées = même résultat. D'où les moteurs purs, l'horloge injectée, les tris, les arrondis à la fin, le départage alphabétique.
4. **Pas d'IA dans les calculs.** L'IA (optionnelle, externe) ne fait que reformuler un texte déjà juste.
5. **0 € et local.** Chaque choix d'outil est passé par ce filtre.
6. **Trois façons de changer un réglage :**
   - **métier** (seuils, paliers…) → base + écran admin + historique, effet immédiat ;
   - **technique** (sécurité, quotas, IA, carte…) → variables d'environnement, redémarrage ;
   - **au déploiement** (zones météo, sentiers, règles de calcul) → fichiers versionnés, redémarrage.
7. **Les règles d'architecture sont vérifiées par des outils**, pas seulement par la relecture.

---

## Petit glossaire

| Terme | En clair |
|---|---|
| **ADR** | Fiche qui documente une décision technique et ses raisons |
| **Backend / Frontend** | Le cerveau (serveur) / l'écran (ce que voit l'utilisateur) |
| **Monorepo / workspace** | Un seul dépôt Git qui contient plusieurs projets (ici `shared`, `web`, `server`) |
| **Double DAG** | Règle de rangement : les dépendances vont toujours dans le même sens, sans boucle, entre projets puis entre dossiers |
| **Composition Root** | Le fichier unique qui assemble et démarre l'application (`server/src/index.ts`) |
| **Docker / conteneur** | Boîte qui contient un programme et tout ce qu'il lui faut, pour qu'il tourne pareil partout |
| **Docker Compose** | Fichier qui lance plusieurs conteneurs ensemble d'une seule commande |
| **Nginx** | Serveur web qui envoie les pages au navigateur et relaie `/api` vers le backend |
| **PostGIS** | Extension de PostgreSQL pour la géographie (distances, zones, tracés 3D) |
| **Migration** | Fichier qui fait évoluer le schéma de la base, versionné dans le dépôt (`node-pg-migrate`) |
| **GeoJSON** | Format texte standard pour décrire des formes géographiques |
| **WGS 84** | Le système de coordonnées GPS classique (latitude/longitude) |
| **PWA** | Site web installable sur l'écran d'accueil comme une appli |
| **Service Worker** | Petit programme du navigateur qui permet l'installation et un écran hors connexion |
| **Session / cookie** | Ticket de connexion : le cookie porte un numéro, la base sait à qui il correspond |
| **JWT** | Jeton autonome signé, valable jusqu'à expiration (écarté ici) |
| **Hachage (Argon2id)** | Transformation à sens unique d'un mot de passe : on peut vérifier, pas retrouver |
| **CSRF** | Attaque où un autre site fait agir ton navigateur à ta place ; parée par `SameSite` + contrôle d'origine |
| **pino / redact** | Bibliothèque de journaux / son option qui masque les champs sensibles |
| **Mailpit** | Faux serveur d'e-mails pour la démo : les mails s'affichent dans une page locale |
| **Ollama** | Logiciel qui fait tourner une IA en local ; ici externe au projet et optionnel |
| **Variable d'environnement** | Réglage passé au programme au démarrage, hors du code (fichier `.env`) |
| **Cache** | Copie locale des données reçues, pour ne pas redemander à chaque fois |
| **Quota** | Nombre maximum d'appels autorisés par une source gratuite |
| **Graphe** | Réseau de points (jonctions) reliés par des lignes (tronçons de sentier) |
| **Fonction pure** | Fonction qui donne toujours le même résultat pour les mêmes entrées, sans rien lire d'autre |
| **Déterministe** | Reproductible à l'identique |
| **Douglas-Peucker** | Algorithme qui allège une trace en retirant les points superflus |
| **XSD** | Fichier qui décrit la forme officielle d'un format XML (ici GPX 1.1) |
| **Vitest / Playwright** | Outil de tests / outil qui pilote un vrai navigateur pour tester |
| **Mock / simulation** | Faux composant utilisé en test à la place du vrai (source météo, e-mail, IA) |
| **msw** | Outil qui intercepte les appels HTTP en test et renvoie des réponses préparées |
| **CASE-ARCH** | Tests qui vérifient le rangement et la forme du code, pas son comportement |
| **ESLint / Prettier** | Vérificateur de règles de code / mise en forme automatique |
| **CI (GitHub Actions)** | Robot qui lance les vérifications à chaque demande de fusion |
| **PR** | Demande de fusion d'une branche dans la branche principale |
| **gitleaks** | Outil qui détecte les secrets (clés, mots de passe) dans les commits |
| **Zod** | Bibliothèque qui vérifie que des données ont la bonne forme avant de les utiliser |

---

## Ce qui reste ouvert (à garder en tête)

**Réglé depuis la première version de ce document :** point sur la frontière de deux zones (ordre alphabétique), auteur d'un forçage dont le compte est supprimé (« compte supprimé »), outil de validation GPX (`xmllint-wasm`), CI (GitHub Actions), IA (Ollama externe), journaliseur (`pino`).

**Encore ouvert :**

- **Paramètres métier modifiables par l'admin** : choix hors CDC → spec `SPEC-ADMIN-05` à écrire, `SPEC-ADMIN-01` à étendre.
- **Valeurs provisoires à valider en recette** : 5 échecs / 15 min, 8 caractères, session 7 j, lien 30 min, paliers VMA, valeurs par défaut, plafond et tolérances GPX (10 m, 2 %).
- **Revue du catalogue des sources avec le client** (`REQ-113`) : marée en estimation, solunaire local, points d'eau OSM, vigilances départementales `974` (à répercuter dans `SPEC-CALC-06`).
- **Critère dont la zone a disparu** : « non évaluable » sans désactiver le sentier, à confirmer en recette.
- **Décisions d'équipe du 30/11 et du 01/12** sur la pêche et le comparateur : à confirmer en recette.
- **Durées de conservation** (données perso `ZO-26`) et **données de forme = données de santé ?** (`ZO-33`).
- **Barème pêche, formule du score comparatif, rayon « proches du départ », définition de « vigilance majeure »** : à trancher dans les specs puis à mettre dans les tables de règles.
- **Liste des montres de test** pour fixer le plafond de points GPX.
- **Arbitrages `ARB-*` encore ouverts** (CALC, TRAIL, PECHE, COMP, GPX, REF, AUTH) : ils peuvent ajuster les valeurs et les jeux de test, sans remettre en cause l'architecture.
