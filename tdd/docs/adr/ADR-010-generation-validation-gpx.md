# ADR-010 — Génération, simplification de trace et validation GPX 1.1

**Statut :** accepté
**Date :** 26/11/2026 (accepté le 30/11/2026)
**Décidé par :** équipe projet

---

## Contexte

Sur le terrain, en zone sans réseau, le fichier `.gpx` est le seul support de
l'utilisateur (Contrainte 6) : l'application ne fonctionne que connectée
(`REQ-109`, `CR-001/Q27`) et ne se synchronise avec aucune montre (`CR-001/Q19`).
L'utilisateur authentifié (`R-16`) valide un tracé et le télécharge (`REQ-011`) ;
le fichier respecte le format standard (`REQ-110`).

Ce que les specs fixent déjà :

- **Validation** (`SPEC-GPX-01` v5) — un seul tracé validé à la fois (trajet
  choisi, trajet conseillé ou parcours proche) ; toute modification du trajet
  choisi, du trajet conseillé ou des critères l'annule ; état des sentiers (`R-02`),
  verdict (`REQ-029`, `R-19`) et vigilances majeures (`R-19`) relus à la validation,
  avec confirmation explicite sur **tout** tracé (trajet choisi **ou** conseillé)
  dont le verdict n'est pas favorable ou sous vigilance majeure `R-19` (avec
  rappel éventuel des alertes `R-11` / `REQ-026`, sans qu'une alerte `R-11` seule
  déclenche la confirmation) et traitement asymétrique de l'`état inconnu`
  (`trajet conseillé` refusé et recalculé vs `trajet choisi` averti et confirmable) ;
  tracé validé non conservé au-delà de la session de préparation (décision
  d'équipe du 30/11/2026, à confirmer à la recette ; `R-16`).
- **Contenu et relecture** (`SPEC-GPX-02` v5) — une trace continue qui suit le tracé validé
  sentier par sentier, sans tronçon hors référentiel (`R-01`) ; en
  aller-retour : aller puis retour, fin au point de départ ; altitude du
  référentiel sur chaque point, et aucun point avec une altitude supposée ; nom
  du parcours (départ et arrivée du tracé validé), date et heure de
  production ; mention d'aide indicative (par extension de `R-14`), qui nomme
  les sentiers signalés fermés ou désactivés (sans exposer `auteur` ni `motif`
  d'un forçage `R-08`) ; points d'eau affichés par `SPEC-CALC-05` réévalués en
  disponibilité et péremption avant production, exportés en points de passage
  avec l'avertissement de `R-09`, ou mention de l'indisponibilité ou péremption
  de leur source (`R-07`, `REQ-103`) ; aucune donnée personnelle (Contrainte 9),
  aucun temps estimé ; nom de fichier
  `meteosport_<départ>_<arrivée>_<AAAA-MM-JJ>.gpx`. État des sentiers, verdict et
  vigilances `R-19` relus au téléchargement avec asymétrie `état inconnu` et
  nouvelle confirmation si dégradation (`SPEC-GPX-02` `AC-8`, cas limite 9).
  Refus du tracé d'un autre utilisateur (`REQ-105`). Aucun fichier partiel sans
  connexion.
- **Conformité** (`SPEC-GPX-03`) — GPX 1.1 ; contrôle contre le schéma public
  à chaque production **et** dans les tests ; aucun fichier non conforme remis ;
  caractères accentués et spéciaux restitués ; simplification d'une trace qui
  dépasse le nombre maximal de points, dans une tolérance d'écart (10 m,
  hypothèse) et une tolérance de distance (2 %, hypothèse ; paramètres
  centralisés dans `SPEC-ARCH-05` au titre de `REQ-115`), en gardant départ,
  arrivée, point de demi-tour et jonctions ; points d'eau non modifiés ; en cas
  de conflit, **le nombre maximal de points prime**.

Décisions déjà prises : backend Express 5 / TypeScript (`ADR-001`) ;
géométries en WGS 84 (`ADR-002`) ; sessions serveur dans PostgreSQL
(`ADR-004`) ; nombre maximal de points et tolérances en paramètres (`ADR-003`,
`SPEC-ARCH-05`, `REQ-115`) ; graphe des sentiers et jonctions (`ADR-007`) ;
points d'eau, état des sentiers et verdict calculés par les moteurs
(`ADR-008`) ; stratégie de tests et horloge unique (`ADR-011`) ; qualité
statique (`ADR-012`).

## Options envisagées

### Écriture du XML

#### Option S1 — Bibliothèque de construction XML (xmlbuilder2)

| | |
|---|---|
| Ce qu'elle apporte | Arbre XML construit élément par élément, encodage UTF-8 et échappement des caractères réservés pris en charge (`SPEC-GPX-03` cas limite 4) ; licence MIT, sans module natif. L'équipe garde la main sur le contenu GPX. |
| Ce qu'elle coûte | Une dépendance ; le modèle GPX (ordre des éléments imposé par le schéma) est à écrire par l'équipe. |
| Ce qu'elle rend difficile plus tard | Rien de notable. |

#### Option S2 — Bibliothèque GPX dédiée

| | |
|---|---|
| Ce qu'elle apporte | Modèle GPX prêt à l'emploi. |
| Ce qu'elle coûte | Moins de contrôle sur le texte des points de passage et des métadonnées ; paquets peu maintenus. |
| Ce qu'elle rend difficile plus tard | Corriger un écart au schéma situé dans la bibliothèque. |

#### Option S3 — Gabarit texte écrit à la main

| | |
|---|---|
| Ce qu'elle apporte | Aucune dépendance. |
| Ce qu'elle coûte | Échappement et encodage à la charge de l'équipe : première cause de fichiers invalides. |
| Ce qu'elle rend difficile plus tard | Faire évoluer le contenu sans casser la conformité. |

### Simplification

#### Option D1 — Douglas-Peucker par morceaux, tolérance relevée jusqu'au plafond

| | |
|---|---|
| Ce qu'elle apporte | Écart maximal à la trace d'origine garanti par construction (la tolérance) ; points clés protégés en coupant la trace à leur niveau ; algorithme connu et simple à tester. |
| Ce qu'elle coûte | Si la tolérance d'écart ne suffit pas à passer sous le plafond, elle doit être relevée, donc dépassée. |
| Ce qu'elle rend difficile plus tard | Viser un nombre exact de points. |

#### Option D2 — Visvalingam-Whyatt

| | |
|---|---|
| Ce qu'elle apporte | Atteint exactement le plafond ; rendu visuel souvent plus naturel. |
| Ce qu'elle coûte | L'écart maximal n'est pas borné par l'algorithme : il faut le mesurer après coup pour vérifier `SPEC-GPX-03` AC-4. |
| Ce qu'elle rend difficile plus tard | Expliquer à la recette pourquoi un point a disparu. |

### Validation contre le schéma

#### Option V1 — xmllint compilé en WebAssembly

| | |
|---|---|
| Ce qu'elle apporte | Le validateur de référence (libxml2) sans module natif à compiler dans l'image Docker ; même résultat en test et en production. |
| Ce qu'elle coûte | Quelques dizaines de millisecondes par fichier ; paquet moins répandu que les liaisons natives. |
| Ce qu'elle rend difficile plus tard | Rien de notable. |

#### Option V2 — Liaison native libxmljs2

| | |
|---|---|
| Ce qu'elle apporte | Plus rapide. |
| Ce qu'elle coûte | Compilation native dans l'image Node, source fréquente d'échecs de build ; maintenance irrégulière. |
| Ce qu'elle rend difficile plus tard | Monter de version de Node. |

#### Option V3 — xmllint du système, appelé en sous-processus

| | |
|---|---|
| Ce qu'elle apporte | Outil standard. |
| Ce qu'elle coûte | Dépend du contenu de l'image ; un processus lancé à chaque téléchargement ; tests différents selon le poste. |
| Ce qu'elle rend difficile plus tard | Exécuter les tests hors conteneur. |

### Conservation du tracé validé

#### Option T1 — Dans la session serveur

| | |
|---|---|
| Ce qu'elle apporte | Disparaît avec la session (`SPEC-GPX-01`, décision d'équipe du 30/11/2026) ; accessible seulement par son titulaire, sans identifiant dans l'URL (`REQ-105`, `ADR-004`). |
| Ce qu'elle coûte | Une donnée de plus dans la session. |
| Ce qu'elle rend difficile plus tard | Retélécharger après reconnexion (non demandé). |

#### Option T2 — Table dédiée avec expiration

| | |
|---|---|
| Ce qu'elle apporte | Survit à une reconnexion. |
| Ce qu'elle coûte | Une table et une purge de plus, pour un besoin que `SPEC-GPX-01` écarte. |
| Ce qu'elle rend difficile plus tard | Rien de notable. |

#### Option T3 — Tracé renvoyé par le navigateur

| | |
|---|---|
| Ce qu'elle apporte | Aucun stockage. |
| Ce qu'elle coûte | Le serveur doit tout revérifier ; un tracé fabriqué côté client devient possible. |
| Ce qu'elle rend difficile plus tard | Garantir qu'un fichier correspond à un tracé réellement validé. |

## Décision

Nous retenons la production du fichier **dans le backend, à chaque
téléchargement**, à partir du tracé validé **gardé dans la session serveur**
(option **T1**) ; le XML est écrit avec **`xmlbuilder2`** (option **S1**), la
trace simplifiée par **Douglas-Peucker par morceaux** (option **D1**), et chaque
fichier **validé contre le schéma XSD GPX 1.1 avec le paquet `xmllint-wasm`**
(libxml2 en WebAssembly, licence gratuite `REQ-102` vérifiée avant ajout,
option **V1**) avant d'être remis.

**Répartition dans le Double DAG (`ADR-001`, `SPEC-ARCH-01`..`04`, `SPEC-ARCH-08`) :**
- `shared/src/schemas/` — contrats `Zod` de validation du tracé validé et des
  réponses/confirmations ;
- `server/src/domain/` — simplification géométrique UTM 40S / Douglas-Peucker et
  sérialisation XML pure via `xmlbuilder2` recevant `now` de `Horloge` (conforme
  `SPEC-ARCH-02`, zéro I/O) ;
- `server/src/types/` — port `ValidateurXsdGpx` ;
- `server/src/libs/` — adaptateur `xmllint-wasm` et lecture `fs` du fichier XSD
  embarqué (`server/assets/gpx/gpx-1.1.xsd`) ;
- `server/src/services/` — orchestration validation/relecture/production et
  gestion de l'instantané `traceValide` en session ;
- `server/src/controllers/`, `server/src/routes/` — routes et contrôleurs
  enregistrés dans le registre `ADR-011` (`Cache-Control: no-store`,
  `Content-Disposition: attachment`, protection CSRF `ADR-004`), raccordés dans
  `server/src/routes/app.routes.ts` et montés par `server/src/index.ts` ;
- `web/src/libs/` — téléchargement `Blob` côté client HTTP unique avec gestion
  réseau/`401`/`502`/`504` (`ADR-006`).

### Validation et conservation

1. **Tracé validé.** À la validation (`SPEC-GPX-01` v5), le backend relit
   l'état des sentiers (`R-02`), le verdict (`ADR-008`) et les vigilances
   majeures (`R-19`) :
   - un `trajet conseillé` dont un sentier est devenu fermé, désactivé ou passé à
     `état inconnu` (`SPEC-TRAIL-07` `AC-9`, choix de prudence d'équipe) est
     refusé et recalculé (`AC-6`) ;
   - un `trajet choisi` contenant un sentier fermé/désactivé ou passé à
     `état inconnu` (`SPEC-TRAIL-07` `AC-8`), ainsi que **tout tracé** (`trajet
     choisi`, `trajet conseillé` ou `parcours proche`) dont le verdict n'est pas
     favorable (`défavorable` ou `à risque`) ou dont le secteur est sous
     vigilance officielle majeure `R-19`, n'est validé qu'après confirmation
     explicite transmise par la requête de validation (`AC-3`), après rappel des
     alertes en cours (y compris les alertes `R-11` / `REQ-026`, étant entendu
     qu'une alerte `R-11` seule sur un sentier ouvert à verdict favorable ne
     déclenche pas de confirmation).

   La session serveur (`connect-pg-simple`, `ADR-004`) reçoit alors un
   **instantané borné** (clé `traceValide`, sans table dédiée, cloisonné au
   compte de la session et détruit avec elle à la déconnexion, expiration ou
   suppression `SPEC-AUTH-10`) :
   - type (`trajet_choisi`, `trajet_conseille`, `parcours_proche`), liste
     ordonnée des identifiants d'arêtes du graphe avec sens de parcours
     (`ADR-007`), positions de départ et d'arrivée projetées sur leur arête,
     aller simple ou aller-retour ;
   - empreinte et paramètres complets de recherche nécessaires pour détecter un
     changement de critère (`AC-4`) et recalculer un `trajet conseillé` en cas de
     refus (`AC-6` / `AC-8`) ;
   - instantané des états initiaux des sentiers, du verdict initial et des
     vigilances majeures `R-19` confirmées à la validation (permettant de
     détecter toute dégradation au téléchargement).
   Aucune géométrie n'est copiée dans la session : la taille JSON de l'instantané
   reste bornée (quelques kilo-octets) et la géométrie est relue dans le
   référentiel (`ADR-002`) au téléchargement. La trace commence et finit sur le
   référentiel ; aucun segment n'est ajouté pour rejoindre un lieu saisi à
   distance (`R-01`, `SPEC-GPX-02` cas limite 3).
2. **Annulation.** Toute modification du trajet choisi, du trajet conseillé ou
   des critères retire le tracé validé de la session (`SPEC-GPX-01` AC-4) : les
   services backend de recherche et d'ajustement (`ADR-007`) effacent le tracé
   validé de la session serveur dès qu'une modification intervient (sans reposer
   sur le seul client). Un seul tracé validé à la fois. Il disparaît avec la
   session (déconnexion, expiration, suppression du compte, `ADR-004`, `R-16`).
3. **Accès.** La route de téléchargement ne prend aucun identifiant : elle
   exporte le tracé validé de la session courante, ce qui rend impossible le
   téléchargement du tracé d'un autre utilisateur (`REQ-105`, même principe que
   les routes « mon compte » d'`ADR-004`).

### Production

4. **Relecture au téléchargement.** Avant toute sérialisation (`SPEC-GPX-02`
   v5), le backend relit dans `ADR-008` l'état de chaque sentier du tracé, le
   verdict, les vigilances majeures `R-19` et réévalue la disponibilité et la
   péremption de la source des points d'eau (`SPEC-CALC-05`, `REQ-103`, `R-07`,
   `SPEC-GPX-02` cas limites 4 et 8, `AC-5`), puis compare à l'instantané
   conservé en session :
   - si un sentier est devenu fermé ou désactivé, la validation est annulée et
     aucun fichier n'est produit (`SPEC-GPX-02` cas limite 9) ;
   - si un sentier d'un `trajet conseillé` bascule à `état inconnu`, la
     validation est annulée et le `trajet conseillé` est recalculé (`SPEC-GPX-01`
     `AC-6` / `SPEC-GPX-02` `AC-8`) ;
   - si un sentier d'un `trajet choisi` bascule à `état inconnu` (sans
     fermeture ni désactivation), la validation n'est pas annulée
     automatiquement : le téléchargement exige une nouvelle confirmation
     explicite après avertissement ;
   - si le verdict se dégrade en non favorable ou qu'une nouvelle vigilance
     majeure `R-19` survient (non déjà confirmée), aucun fichier n'est remis
     sans nouvelle confirmation explicite après rappel du verdict et des
     alertes en cours (`SPEC-GPX-02` `AC-8`).
5. **Contenu** (GPX 1.1, ordre imposé par le schéma) :
   - attributs GPX 1.1 : `version="1.1"`,
     `xmlns="http://www.topografix.com/GPX/1/1"` (`SPEC-GPX-03` AC-1),
     `creator` = nom de l'application (`MeteoSport`) ;
   - `metadata` : nom du parcours (départ et arrivée du tracé validé),
     description (mention d'aide indicative, précision qu'il ne remplace pas
     les bulletins officiels par extension de `R-14`, rappel qu'il ne contient
     pas les prévisions météo ni un état complet et actualisé des sentiers
     hormis les sentiers signalés fermés ou désactivés à la date de préparation
     — sans jamais exposer l'`auteur` ni le `motif` d'un éventuel forçage `R-08`,
     `SPEC-ADMIN-02` AC-5, `SPEC-TRAIL-05` AC-2/AC-7 —, rappel de vérifier
     l'état des sentiers et la météo, rappel d'emporter toute sa réserve d'eau,
     indisponibilité ou péremption de la source des points d'eau le cas échéant
     selon `SPEC-GPX-02` cas limite 8 et AC-5, date et heure de préparation en
     heure de La Réunion `UTC+4` fournies par `Horloge.maintenant()` selon
     `ADR-011`), et élément `time` de production au format date-heure du schéma
     issu de `Horloge.maintenant()` ;
   - `wpt` : un point de passage par point d'eau affiché après déduplication à
     l'affichage (`SPEC-CALC-05` cas limite 5), position inchangée, nom
     contenant « indicatif », description reprenant l'avertissement de `R-09` ;
   - `trk` : une seule trace, un seul segment continu : l'aller, puis le retour
     en aller-retour ; `ele` quand le référentiel fournit l'altitude, absent
     sinon (`SPEC-GPX-02` cas limite 6, `SPEC-GPX-03` cas limite 5) ; aucun
     élément `time` sur les points (aucun temps estimé).
6. **Aucune donnée personnelle.** Le générateur ne reçoit que le tracé, les
   points d'eau, les états des sentiers et la date de production issue de
   `Horloge.maintenant()` (`UTC+4`, `ADR-011`) ; il n'a pas accès au profil ni
   au compte (`Contrainte 9`). Le nom du fichier suit
   `meteosport_<départ>_<arrivée>_<AAAA-MM-JJ>.gpx`, obtenu par sanitisation
   déterministe conforme à `SPEC-GPX-02` `AC-4`/`AC-6` : translittération ASCII
   sans accent, passage en minuscules, remplacement de chaque séquence de
   caractères hors `[a-z0-9_-]` (espaces, `'`, `/`, `:`, `→`, parenthèses, etc.)
   par un tiret `-` unique avec suppression des tirets en début/fin ; `<départ>`
   et `<arrivée>` proviennent du tracé validé (`SPEC-GPX-02` cas limite 10 :
   extrémité de la trace en suggestion `SPEC-TRAIL-04`, point de demi-tour en
   aller-retour).
7. **Encodage.** UTF-8 déclaré ; échappement par la bibliothèque. Le texte
   affiché (noms accentués) n'est jamais translittéré dans le contenu du
   fichier, seulement dans son nom.

### Simplification

8. **Déclenchement.** Seulement si le nombre de points de la trace complète
   dépasse le plafond paramétré (`ADR-003`) ; sinon tous les points du
   référentiel sont exportés (`SPEC-GPX-03` cas limite 3).
9. **Méthode.** La trace de l'aller est projetée en UTM 40 Sud pour mesurer les
   écarts en mètres, puis coupée aux points protégés : départ, arrivée (point
   de demi-tour en aller-retour) et jonctions entre sentiers. Chaque morceau est
   simplifié par Douglas-Peucker à la tolérance d'écart paramétrée. Lors du
   réassemblage des morceaux consécutifs, le point de jonction partagé entre la
   fin d'un morceau et le début du suivant est dédupliqué pour conserver une
   trace continue sans doublon. Les points conservés gardent leur position et
   leur altitude d'origine. La méthode est déterministe (`REQ-107`) : deux
   téléchargements du même tracé validé donnent des fichiers identiques, hormis
   la date de préparation (`SPEC-GPX-02` cas limite 4).
10. **Plafond.** Si le total dépasse encore le plafond, la tolérance est relevée
    par recherche dichotomique sur `[tolérance_nominale, borne_haute]` — où
    `borne_haute` est bornée par le diamètre maximal de la trace en UTM 40 Sud
    — avec un nombre maximal fixe d'itérations garantissant une terminaison
    déterministe en arithmétique flottante ; le plafond prime (`SPEC-GPX-03`
    `AC-4`, décision d'équipe du 30/11/2026).
    - **Aller-retour et point de demi-tour :** en aller-retour symétrique, le
      retour est l'aller simplifié parcouru en sens inverse en partageant le
      **point de demi-tour unique** sans le dupliquer : pour `k` points sur
      l'aller, la trace complète compte `2k - 1` points ; la cible de
      simplification de l'aller est donc `floor((plafond + 1) / 2)` (gérant
      tout `plafond` pair ou impair sous contrainte `2k - 1 <= plafond`).
    - **Repli si points protégés seuls `> plafond` :** si même avec tolérance
      maximale les seuls points protégés (départ, arrivée/demi-tour et jonctions
      intermédiaires) excèdent le budget cible, le départ et l'arrivée (ou
      demi-tour) restent obligatoirement préservés et les jonctions
      intermédiaires sont simplifiées secondairement par Douglas-Peucker afin de
      garantir impérativement `<= plafond` conformément à `SPEC-GPX-03` `AC-4`.
11. **Contrôle.** Après simplification, l'écart maximal effectif et l'écart de
    distance avec le tracé du référentiel sont mesurés. Un dépassement de l'une
    des tolérances est journalisé (via le journaliseur injecté sans `console`,
    `ADR-004`, `ADR-012`) avec le parcours concerné ; le fichier est remis (le
    plafond prime) et le cas alimente la revue des tolérances à la recette
    (`SPEC-GPX-03`).

### Validation contre le schéma

12. **Schéma embarqué.** Le schéma XSD officiel GPX 1.1 est versionné dans le
    dépôt à l'emplacement applicatif partagé **`server/assets/gpx/gpx-1.1.xsd`**
    (embarqué dans l'image Docker serveur pour la production et réutilisé par
    les tests d'`ADR-011`, point 16) ; il n'est jamais téléchargé à
    l'exécution.
13. **À chaque production.** Le fichier est validé avec **`xmllint-wasm`**
    (libxml2 en WebAssembly, `server/src/libs/`) avant d'être envoyé. En cas
    d'écart, aucun fichier n'est remis, un message signale l'erreur à
    l'utilisateur et l'écart est journalisé via le journaliseur injecté
    (`SPEC-GPX-03` AC-5, `ADR-004`, `ADR-012`).
14. **Dans les tests.** Les jeux de référence du panel pilote (aller simple et
    aller-retour, trace longue, noms accentués et caractères spéciaux, points
    sans altitude, sans point d'eau, points d'eau indisponibles ou périmés)
    produisent des fichiers validés par le même outil avec `Horloge.maintenant()`
    injectée (`ADR-011` points 6, 7 et 16), et comparés au tracé de référence
    (`SPEC-GPX-03` AC-1, AC-2, AC-4), complétés par un fichier volontairement
    non conforme rejeté (`SPEC-GPX-03` AC-5 / `CASE-GPX-20`). L'import réel
    sur les appareils de test (`SPEC-GPX-03` AC-3 / `CASE-GPX-18`) est tracé
    par fiches de recette sous `tdd/docs/` (`ADR-011` point 17). La couverture
    unitaire, intégration API, E2E Playwright (`REQ-109`, téléchargement) et
    accès croisé (`REQ-105`) suit la stratégie d'`ADR-011` (points 1, 16, 17,
    19).
15. **Envoi.** Le fichier n'est envoyé qu'une fois entièrement produit et
    validé, avec un en-tête de téléchargement : pas de fichier partiel
    (`SPEC-GPX-02` cas limite 1).

## Raisons

- **Backend plutôt que navigateur.** La relecture de l'état des sentiers au
  téléchargement, le refus du tracé d'un autre utilisateur et la validation
  contre le schéma exigent le serveur ; un fichier produit dans le navigateur
  pourrait être remis sans ces contrôles.
- **Session plutôt que table.** `SPEC-GPX-01` ne conserve pas le tracé au-delà
  de la session : la session serveur d'`ADR-004` a exactement cette durée de
  vie, et son cloisonnement règle `REQ-105` sans contrôle supplémentaire.
- **xmlbuilder2.** L'échappement et l'encodage sont la cause la plus courante
  d'un GPX invalide ; une bibliothèque les règle, sans module natif dans
  l'image Docker (`ADR-001`), tout en laissant l'équipe écrire le contenu exigé
  par `SPEC-GPX-02`.
- **Douglas-Peucker par morceaux.** `SPEC-GPX-03` exprime ses exigences en
  écart maximal et en points protégés : c'est exactement ce que garantit
  Douglas-Peucker sur des morceaux coupés aux points clés. La relève de la
  tolérance applique la priorité du plafond sans changer d'algorithme.
- **Validation par libxml2 en WebAssembly.** Le contrôle à chaque production est
  exigé (`SPEC-GPX-03`) ; c'est le validateur de référence, sans compilation
  native, identique en test et en production.

## Conséquences acceptées

- **Coût de chaque téléchargement** : relecture des états, verdict,
  simplification et validation XSD à chaque fois. Acceptable pour un fichier
  produit à la demande d'un utilisateur ; aucun fichier n'est mis en cache.
- **Tolérance d'écart dépassable** quand le plafond l'impose. Le dépassement est
  mesuré et journalisé ; les tolérances et le plafond sont revus à la recette
  sur les appareils de test, comme prévu par `SPEC-GPX-03`.
- **Plafond à fixer sur les appareils de test**, dont la liste n'est pas définie
  (`SPEC-GPX-03`, « Ce qui n'est pas défini »).
- **Deux dépendances** (`xmlbuilder2`, `xmllint-wasm`) et le schéma XSD
  `server/assets/gpx/gpx-1.1.xsd` à versionner dans le dépôt ; licences
  gratuites (`REQ-102`) vérifiées avant l'ajout.
- **Tracé perdu à la déconnexion** : l'utilisateur doit valider de nouveau
  après une reconnexion (décision d'équipe du 30/11/2026 dans `SPEC-GPX-01`, à
  confirmer à la recette).
- **Texte de la mention d'aide indicative et de l'avertissement `R-09` :** la
  mention d'aide indicative est à aligner sur le modèle de CGU (`REQ-020`,
  `R-14`, `SPEC-GPX-02` AC-4) et le libellé exact de l'avertissement `R-09` est
  arrêté à la recette distinctement des CGU (`SPEC-CALC-05`, `SPEC-GPX-02`
  AC-5) ; ils reposent sur des gabarits fixes versionnés du générateur GPX,
  jamais rédigés par l'IA (`R-05`, comme pour les textes types d'`ADR-009`).
- **Points d'eau visibles sans avertissement sur certaines montres**, qui
  n'affichent que le nom d'un point de passage : le mot « indicatif » dans le
  nom limite ce risque, sans l'éliminer (`SPEC-GPX-02`).
- **Dépendances et arbitrages de recette ouverts suivis** :
  - architecture et services : sessions serveur PostgreSQL et instantané borné
    `traceValide` (`ADR-004`) ; paramètres de simplification (`ADR-003`,
    `SPEC-ARCH-05`, `REQ-115`) ; graphe, jonctions et effacement du tracé validé
    en session lors des services de recherche/ajustement (`ADR-007`) ; relecture
    de l'état des sentiers, du verdict et des points d'eau (`ADR-008`) ; horloge
    unique injectée `Horloge.maintenant()`, validation XSD GPX 1.1 sur
    `server/assets/gpx/gpx-1.1.xsd` avec `xmllint-wasm` et stratégie
    `CASE-GPX-*` (`ADR-011`, synchronisé au point 16) ; contrôle statique
    TypeScript `strict` + `noUncheckedIndexedAccess` + `verbatimModuleSyntax`,
    validation `Zod` depuis `unknown` sur les entrées et journaliseur injecté sans
    `console` (`ADR-012`) ;
  - arbitrages de recette encore ouverts (sans remettre en cause `S1+D1+V1+T1`) :
    `ARB-GPX-01` et `ARB-GPX-02` (modèle de CGU `R-14`, libellé exact `R-09` et
    risque de troncature sur montres, liste des appareils de test `Objectif 4`,
    valeurs finales plafond / `10 m` / `2 %`) ; `ARB-ADR-003-03` & `ARB-ARCH-03`
    (valeurs initiales seed des 3 paramètres GPX dans `ADR-003` Option C) ;
    `ARB-CALC-02` (libellé `R-09` et confirmation source/affichage des points
    d'eau, `ARB-ADR-005-02` étant déjà tranché sous réserve de revue client
    `REQ-113`) ; `ARB-TRAIL-02` et `ARB-TRAIL-03` (ajustabilité éventuelle du
    trajet conseillé et aller-retour asymétrique éventuel `SPEC-TRAIL-02` L.199).

## Ce qui nous ferait revenir dessus

- Un appareil de test refuse un fichier pourtant conforme au schéma (trace trop
  longue, extension attendue, trace en un seul segment) : on adapte la forme du
  fichier (segments, plafond) pour cet appareil.
- La simplification dépasse souvent la tolérance de distance sur les sentiers en
  lacets du panel pilote : on essaie Visvalingam-Whyatt (D2) ou une
  simplification qui préserve la longueur.
- xmllint en WebAssembly se révèle trop lent ou mal maintenu : validation à la
  production remplacée par l'outil du système (V3), les tests gardant le même
  schéma.
- Le client demande de retrouver un tracé validé après reconnexion ou sur un
  autre appareil : on passe à une table dédiée (T2).
