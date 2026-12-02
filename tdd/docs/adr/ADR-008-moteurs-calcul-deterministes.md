# ADR-008 — Isolation des moteurs de calcul déterministes et évaluation des règles

**Statut :** proposé
**Date :** 25/11/2026
**Décidé par :** équipe projet

---

## Contexte

Plusieurs calculs décident de ce que l'application présente comme sûr,
favorable ou suffisant :

- temps de parcours et heures de passage (`REQ-005`, `SPEC-CALC-01`), niveau
  par paliers de VMA (`R-20`, `SPEC-CALC-02`), quantités d'eau et de
  nourriture (`REQ-013`, `SPEC-CALC-03`), liste d'équipement (`REQ-012`,
  `SPEC-CALC-04`) ;
- état et désactivation de chaque sentier emprunté (`R-02`, `R-08`,
  `SPEC-TRAIL-05`) : fermeture reçue ou forcée, critères de sécurité des
  sentiers du panel pilote importés dans le référentiel (`R-06`, `REQ-023`,
  `SPEC-REF-05` : sensibilité, condition de déclenchement validée à la recette
  — donnée observée ou prévue, seuil et période éventuelle — et zone météo
  associée, explicite ou déduite du tronçon),
  évalués à l'heure de passage, aller et retour ;
- verdict favorable / défavorable / à risque (`R-19`, `REQ-029`,
  `SPEC-CALC-06`) : critères des sentiers pilotes, grille générale pluie /
  vent / chaleur complétée d'un critère « pluie récente » (décision d'équipe
  de `SPEC-CALC-06`, seuils chiffrés à confirmer à la recette), vigilance
  officielle majeure, mention « indicatif, sentier non calibré » hors panel,
  mention « verdict incomplet » quand une donnée manque ;
- points d'eau proches du tracé, à titre indicatif, sans effet sur la quantité
  d'eau (`R-09`, `SPEC-CALC-05`) ;
- identification des spots de pêche selon vent, houle, marée, solunaire, pluie
  et clarté estimée, avec retrait signalé d'un critère sans source (`REQ-024`,
  `SPEC-PECHE-02`) ;
- score comparatif trail / pêche, refus de recommander si les deux sont
  défavorables, départage par les sports favoris sous le seuil d'équivalence
  (`REQ-028`, `R-12`, `SPEC-COMP-01` à `03`).

Exigences qui encadrent ces calculs :

- `R-05` — règles fixes, tirées de références publiques citées (temps,
  quantités, sécurité) et validées par le client ; une IA ne fait jamais ces
  calculs (`CR-001/Q21`).
- `REQ-107` — mêmes entrées, même résultat ; vérifié par des tests automatisés
  sur des jeux de référence.
- `SPEC-CALC-08` — l'heure courante n'intervient que par les entrées
  explicites (cas limite 2) ; référence publique et date de validation
  consultables pour chaque règle (AC-4) ; égalité stricte avant l'arrondi
  d'affichage (hypothèse) ; un changement de paramètre ne modifie que les
  calculs qui l'utilisent (AC-3). Le lieu où consigner références publiques et
  dates de validation client est précisé au point 9 (`tdd/docs/regles-calcul.md`,
  et seed d'`ADR-003` pour les valeurs initiales `R-20`/`R-17`).
- `R-07` — une donnée indisponible ou périmée n'est jamais remplacée : un
  critère qui en dépend est « non évaluable ».

Décisions déjà prises : backend Express 5 / TypeScript (`ADR-001`) ; paramètres
scalaires métier (`REQ-115` et extensions métier) en base, modifiables par
l'administrateur (choix d'architecture assumé par les développeurs dans
`ADR-003` Option C, hors CDC `REQ-023` / `SPEC-ADMIN-01`), passés aux moteurs en
entrée explicite (`ADR-003`) ; données externes lues dans un cache horodaté
(`ADR-005`) ; tronçons par zone et graphe (`ADR-007`) ; base PostgreSQL /
PostGIS qui « stocke et retrouve, sans décider » (`ADR-002`).

## Options envisagées

### Forme des règles

#### Option A — Tables déclaratives évaluées par un évaluateur commun

| | |
|---|---|
| Ce qu'elle apporte | Les grilles (grille générale du verdict, grille d'équipement, barème de pêche, comparateur) sont des données relues et validées telles quelles par le client ; un seul évaluateur, le même que pour les critères de `SPEC-REF-05` déjà importés comme données ; références et dates de validation portées par la table elle-même. |
| Ce qu'elle coûte | Un format de table et un évaluateur à concevoir et à tester ; une règle qui ne rentre pas dans le format oblige à l'étendre. |
| Ce qu'elle rend difficile plus tard | Exprimer une règle très spécifique (formule non tabulaire), qui reste alors une fonction codée. |

#### Option B — Une fonction TypeScript par règle

| | |
|---|---|
| Ce qu'elle apporte | Simple, typé, sans format intermédiaire. |
| Ce qu'elle coûte | Chaque changement de grille validé par le client passe par le code ; les critères de `SPEC-REF-05`, eux, sont des données : deux mécanismes d'évaluation pour la même question (un critère est-il déclenché ?). |
| Ce qu'elle rend difficile plus tard | Faire relire une grille au client sans lui montrer du code. |

#### Option C — Bibliothèque générique de règles (par exemple json-rules-engine)

| | |
|---|---|
| Ce qu'elle apporte | Moteur existant, format déjà défini. |
| Ce qu'elle coûte | Évaluation asynchrone et à base d'événements, surface importante pour quelques grilles ; déterminisme et état « non évaluable » à vérifier ou à contourner. |
| Ce qu'elle rend difficile plus tard | Prouver la reproductibilité en dehors du comportement interne de la bibliothèque. |

### Modification des règles

#### Option M1 — Fichiers versionnés dans le dépôt, modifiés par l'équipe

| | |
|---|---|
| Ce qu'elle apporte | Conforme aux « règles fixes » de `R-05` : chaque version est datée, relue en revue de code et rattachée à une validation du client. |
| Ce qu'elle coûte | Une évolution de règle demande l'équipe, une validation client et un redémarrage. |
| Ce qu'elle rend difficile plus tard | Un ajustement rapide par le client. |

#### Option M2 — Règles en base, modifiables dans l'espace d'administration

| | |
|---|---|
| Ce qu'elle apporte | Ajustement par le client sans l'équipe, comme les paramètres d'`ADR-003`. |
| Ce qu'elle coûte | Une règle validée peut être changée sans validation tracée : contredit `R-05` et `SPEC-CALC-08` AC-4. |
| Ce qu'elle rend difficile plus tard | Savoir quelle règle validée a produit un verdict passé. |

## Décision

Nous retenons des **tables de règles déclaratives**, en fichiers JSON
versionnés dans le dépôt, modifiés par l'équipe seule et portant chacun leur
référence publique et leur date de validation client, **évaluées par un
évaluateur commun** ; les moteurs de calcul sont des **fonctions pures
regroupées dans un module dédié du backend**, qui reçoivent toutes leurs
entrées explicitement.

### Moteurs de calcul

1. **Module dédié.** Les moteurs (temps et heures de passage, niveau,
   quantités, équipement, points d'eau, état et désactivation des sentiers,
   verdict, scoring pêche, comparateur) et l'évaluateur de règles forment le
   module `server/src/domain/` du workspace backend (`ADR-001`, `SPEC-ARCH-01`,
   `SPEC-ARCH-02`, en respectant l'immutabilité des entrées `SPEC-ARCH-08`,
   l'arité ≤ 4 `SPEC-ARCH-07` et la complexité `SPEC-ARCH-09`). Ils
   n'importent ni la base, ni le réseau (`fetch` ou modules système Node.js
   tels que `node:fs`, `node:http`), ni `process.env`/`process.cwd()`, ni
   l'horloge (`Date.now()`, `new Date()` sans argument), ni le générateur
   aléatoire (`Math.random()`), ni le module d'IA (`ADR-009`) (`SPEC-ARCH-02`
   AC-1/AC-2). Cette discipline d'imports, d'horloge et d'aléatoire est
   garantie techniquement par les règles ESLint d'`ADR-012` (point 6), en
   complément des tests unitaires (`ADR-011`) et de la revue de code.
2. **Entrées explicites.** Chaque calcul reçoit un contexte complet : trajet,
   tronçons par zone et sous-découpage dynamique par créneau horaire
   lorsqu'un tronçon traverse une même zone sur plusieurs créneaux (`ADR-007`
   point 13, `ADR-002`, `SPEC-METEO-04` cas limite 6 / AC-5 — le moteur temps
   et heures de passage attribuant à chaque tronçon sa plage entrée–sortie,
   aller et retour séparément, `SPEC-CALC-01`) ; heure courante (`now`) lue en
   amont pour tout contrôle de fraîcheur (`ADR-005`, `SPEC-METEO-06`,
   `ADR-011` point 6) et date du jour, fuseau de La Réunion ; heure de
   référence de la sortie (heure de départ saisie en trail ; `créneau
   disponible` / `temps disponible` pour la pêche et le comparateur, calé par
   défaut à l'heure courante si seule une durée sur place est saisie ou à une
   heure de début ultérieure optionnelle dans le jour même, `SPEC-PECHE-01`,
   `SPEC-PECHE-02`, `SPEC-COMP-01`, décisions d'équipe du 30/11/2026 à
   confirmer à la recette) ; heure du coucher du soleil (calcul local,
   `ADR-005`), pour signaler une arrivée tardive (`SPEC-CALC-01` cas limite
   6) ; profil ou valeurs par défaut (`R-17`) et classement des sports favoris
   (`REQ-017`, `R-12`, `SPEC-AUTH-07`) ; point de départ, spots de pêche
   (`position précise`, `secteur de pluie` facultatif, distance au point de
   départ `REQ-025`) et points d'eau avec leur date de mise à jour de source
   externe éventuelle (`SPEC-CALC-05`) ; prévisions météo, données marines
   (houle, tendance de marée estimée, vent côtier), données solunaires
   (`ADR-005`), vigilances officielles, cumuls de pluie et états des sentiers
   reçus **avec leur date** (`ADR-005`) ; liste des critères pêche marqués
   « sans source » (`REQ-024`, `SPEC-METEO-01`) ; forçages en cours (`R-08`) ;
   jeu de paramètres lu au début du calcul (`ADR-003`) ; tables de règles et
   critères des sentiers pilotes. La couche applicative (`server/src/services/`,
   `ADR-001`) construit ce contexte ; le module `server/src/domain/` ne va rien
   chercher lui-même.
3. **Sortie tracée.** Chaque résultat est accompagné de sa trace : critères
   évalués et leur issue (déclenché, non déclenché, non évaluable) avec zone,
   heure, passage (aller ou retour, `SPEC-CALC-06` AC-2), valeur prévue et
   seuil franchi, vigilance officielle, sentiers évités ou fermés avec leur
   motif fonctionnel (règle déclenchée ou fermeture et sa date, sans jamais
   exposer l'`auteur` ni le `motif` administrateur enregistrés au titre de
   `R-08`, `SPEC-TRAIL-05` AC-2/AC-7, `SPEC-CALC-06` cas limite 8,
   `SPEC-CALC-07` cas limite 8, `SPEC-ADMIN-02` AC-5), changement de secteur,
   écart avec la plage demandée en mode suggestion (`SPEC-CALC-07` cas limite
   10), mention « indicatif, sentier non calibré », dates des données
   utilisées, valeurs par défaut appliquées (`R-17`), versions des tables de
   règles et des paramètres. Cette trace alimente l'affichage des critères qui
   posent problème (`REQ-029`, `REQ-024`) et fournit directement les `faits
   d'explication` à `ADR-009` (point 1), qui ne recalcule rien
   (`SPEC-CALC-07`).
   Une valeur qui ne peut pas être calculée (par exemple le temps d'un tronçon
   sans altitude, `SPEC-CALC-01` cas limite 5) est rendue comme **non
   calculable** avec son motif ; aucun calcul en aval n'utilise une valeur
   supposée à sa place.
4. **Déterminisme.** Pas de dépendance à l'ordre d'itération d'un objet : les
   collections sont triées par identifiant avant toute agrégation. Les valeurs
   restent non arrondies dans les calculs ; l'arrondi n'intervient qu'à
   l'affichage (`SPEC-CALC-08`, égalité stricte avant arrondi), selon les règles
   des specs (5 minutes pour les temps, `SPEC-CALC-01` ; toujours au-dessus pour
   les quantités, `SPEC-CALC-03` cas limite 5).

### Tables de règles

5. **Fichiers.** Un fichier JSON par grille : grille générale du verdict,
   grille d'équipement, barème de pêche, règles du comparateur, ainsi que les
   règles de calcul du temps et des quantités (coefficients et formules
   tabulées). Chaque fichier porte : identifiant, version, référence publique
   citée (règles visées par `R-05`), date de validation client (toutes les
   règles), et ses lignes.
6. **Format d'une ligne.** Une donnée d'entrée nommée (par exemple pluie
   horaire, rafales, température, cumul de pluie sur une période), une
   agrégation sur les tronçons ou le créneau (maximum, somme, valeur à l'heure
   de passage), une comparaison à un seuil, et un résultat (niveau du verdict,
   article d'équipement, note d'un critère de pêche). La grille d'équipement
   comprend aussi sa liste de base, toujours proposée (décision d'équipe de
   `SPEC-CALC-04`, contenu exact à confirmer à la recette). Les critères de
   sécurité des sentiers pilotes, importés dans le référentiel (`SPEC-REF-05`,
   `ADR-007`), suivent le même format ; un critère porte en plus sa période
   éventuelle et sa zone météo (explicite par hypothèse d'équipe ou déduite du
   tronçon selon `R-03`).
7. **Évaluateur commun.** Il évalue chaque ligne en trois issues : déclenchée,
   non déclenchée, **non évaluable** quand une donnée manque ou est périmée, que
   le tronçon n'a pas de zone ou que son heure de passage n'est pas estimable
   (`R-07`, `SPEC-TRAIL-05` AC-8). Une ligne non évaluable n'est jamais traitée
   comme respectée. Les combinaisons propres à chaque moteur restent dans le
   moteur :
   - **état d'un sentier** (`SPEC-TRAIL-05`) : un forçage en cours remplace
     l'état reçu de la source ; une fermeture connue ou un critère déclenché
     désactive toujours le sentier, même forcé « ouvert » ; sans fermeture
     connue ni critère déclenché : une source d'état indisponible ou périmée
     donne « inconnu — source indisponible » sans désactivation (`SPEC-TRAIL-05`
     cas limite 3) ; un sentier sans aucune source ni donnée d'état jamais
     reçue reste disponible par défaut (`R-02`, « aucune information d'état —
     disponible par défaut », cas limite 3 bis) ; un critère non évaluable
     (donnée manquante ou périmée, absence de zone ou d'heure de passage
     estimable) est marqué « non évaluable » sans désactiver le sentier
     (`SPEC-TRAIL-05` cas limites 4 et 13) ; un critère dont la zone a disparu
     du découpage est également transmis comme « non évaluable » sans
     désactivation automatique du sentier (`SPEC-REF-05` cas limite 6, AC-5 ;
     `SPEC-METEO-02` cas limite 4, AC-5 ; avec signalement à l'équipe au
     démarrage selon `ADR-003` point 9), sous réserve de confirmation en recette ;
   - **verdict** (`SPEC-CALC-06`) : valeur la plus grave parmi les critères ;
     « à risque » pour un critère de sentier déclenché, un seuil de danger, un
     sentier fermé ou une vigilance majeure (décisions d'équipe de
     `SPEC-CALC-06`, seuils chiffrés à confirmer à la recette), jamais
     « favorable » sous vigilance majeure (`R-19`) ; un critère non évaluable
     impose au moins « défavorable » et la mention « verdict incomplet » ;
     mention « indicatif, sentier non calibré » pour les sentiers hors panel,
     qualifiant aussi le verdict global d'un itinéraire mixte (`SPEC-CALC-06`
     cas limite 6) ; en cas de fermeture ou forçage `R-08` (`cas limite 8`),
     l'`auteur` et le `motif` restent internes à l'administration
     (`SPEC-ADMIN-02` AC-5) ;
   - **équipement** : un article déclenché par plusieurs zones ou passages
     n'apparaît qu'une fois, avec tous ses motifs (`SPEC-CALC-04`) ;
   - **points d'eau** (`SPEC-CALC-05`) : sélection des points d'eau sous la
     distance maximale paramétrée (`ADR-003`), déduplication à l'affichage d'un
     point d'eau partagé entre deux sentiers consécutifs ou à l'aller-retour
     (`cas limite 5`), et, si leur source externe est indisponible ou périmée,
     aucun point d'eau affiché ni supposé avec signalement et maintien de
     l'avertissement `R-09` (`cas limite 4`, AC-4) ;
   - **pêche** (`SPEC-PECHE-02`, décisions d'équipe du 30/11/2026 à confirmer
     à la recette) : retrait permanent signalé d'un critère sans source gratuite
     (`REQ-024`), distinct de l'exclusion provisoire avec signalement d'un
     critère momentanément indisponible ou périmé sans bloquer le reste du
     classement (`cas limite 4`, AC-7) ; clarté « indisponible » sans cumul de
     pluie ni secteur de pluie valide (`R-10`, `cas limite 2`) ; prise en
     compte de la distance au point de départ sans filtre dur d'exclusion
     (`REQ-025`, `SPEC-PECHE-01` AC-3) ; maintien dans le classement d'un spot
     sous vigilance majeure `R-19` avec alerte prioritaire et statut
     explicitement non favorable (`cas limite 5`, AC-8) ; en cas
     d'indisponibilité des vigilances, aucune confirmation d'absence de
     vigilance n'est inventée (`cas limite 5 bis`, AC-10) ; en cas vide, aucune
     recommandation qualifiée si tous les critères `REQ-024` sont sans source
     (`cas limite 6`), et classement informatif non favorable si tous les spots
     sont défavorables (`cas limite 7`) ;
   - **comparateur** (`SPEC-COMP-01` à `03`, décisions d'équipe du 30/11/2026 à
     confirmer à la recette) : filtrage sur les sentiers pilotes et spots
     proches du point de départ (`SPEC-COMP-01`) ; réutilisation des moteurs du
     verdict et de la pêche ; côté trail, un verdict au moins « défavorable »
     (« défavorable » ou « à risque », y compris par fermeture/forçage ou
     `R-19`) agrégé sur tous les sentiers pilotes proches déclenche le cas
     double défavorable si la pêche est également défavorable (`REQ-028`,
     `SPEC-COMP-02` AC-1) ; si toutes les sources requises pour une activité
     sont indisponibles ou périmées, elle bascule en état « non évaluable »
     sans faux double défavorable (`R-07`, `SPEC-COMP-01` cas limite 5,
     `SPEC-COMP-02`) ; de même, une indisponibilité **partielle** ne compte
     pas : une activité défavorable uniquement par des critères non
     évaluables (plancher « défavorable » avec « verdict incomplet » de
     `SPEC-CALC-06` cas limite 9, par exemple vigilance seule indisponible)
     ne déclenche pas le double défavorable, alors qu'un critère défavorable
     ou à risque établi sur des données disponibles compte toujours
     (`SPEC-COMP-02` cas limite 8 et AC-7, décision d'équipe du 01/12/2026) ;
     le double défavorable prime sur le départage, puis
     seuil d'équivalence et ordre des sports favoris (`R-12`, `SPEC-COMP-03`),
     sans inventer de préférence si le classement des sports favoris manque
     (`SPEC-AUTH-07` cas limite 2, `SPEC-COMP-03`).
8. **Validation et chargement.** La lecture disque des fichiers JSON relève de
   `server/src/libs/`, les schémas de validation Zod depuis `unknown` de
   `server/src/config/` (ou `shared/src/schemas/`, `ADR-012` point 3,
   `SPEC-ARCH-08`) et l'orchestration au démarrage de `server/src/services/`
   (`SPEC-ARCH-01`, `SPEC-ARCH-03`, `SPEC-ARCH-05`) ; une table invalide empêche
   le démarrage. Elles ne sont pas modifiables depuis l'application. Seuls les
   paramètres d'`ADR-003` (paliers de VMA, valeurs par défaut, seuil
   d'équivalence, âges maximaux…) restent réglables par l'administrateur ; une
   table peut y faire référence par leur clé.
9. **Documentation.** Le document `tdd/docs/regles-calcul.md` présente chaque
   table, sa référence publique (`R-05`) et sa date de validation client
   (`SPEC-CALC-08` AC-4, convention de traçabilité d'équipe), renvoie au fichier
   JSON qui fait foi (ou au seed d'`ADR-003` pour les valeurs initiales des
   paliers VMA et valeurs par défaut), et consolide ou référence les citations
   publiques (`R-05`) et validations client des critères de sécurité des
   sentiers du panel pilote (`SPEC-TRAIL-05` AC-10, `REQ-023`).

### Tests

10. Les jeux de référence (`REQ-107`, `SPEC-CALC-08` AC-2) appellent les moteurs
    de `server/src/domain/` directement avec un contexte complet, sans base ni
    réseau, en couvrant `CALC`, `PECHE`, `COMP` ainsi que l'évaluateur d'état et
    de désactivation des sentiers (`SPEC-TRAIL-05`, dont cas limites 3, 3 bis,
    4, 7, 13 et `CASE-TRAIL-53`) et l'évaluateur commun des critères
    `SPEC-REF-05` ; chaque cas vérifie le résultat et la trace, avec égalité
    stricte avant arrondi. Un test vérifie qu'un même contexte calculé deux fois
    donne un résultat identique.

## Raisons

- **Une seule façon de dire « ce critère est-il déclenché ? ».** Les critères
  des sentiers pilotes sont des données importées (`SPEC-REF-05`) ; écrire la
  grille générale, l'équipement et la pêche dans le même format évite deux
  mécanismes à tester pour la même question, et l'état « non évaluable » de
  `R-07` est traité une seule fois.
- **Le client valide des tables, pas du code.** `R-05` demande des règles
  validées par le client ; une table lisible, avec sa référence et sa date, se
  relit en recette (option A plutôt que B).
- **« Règles fixes » au sens de `R-05`.** Les règles changent par une nouvelle
  version validée et relue (M1), pas par un réglage à l'écran (M2) ; la
  souplesse demandée par le client passe par les paramètres d'`ADR-003`, dont la
  liste est bornée par `REQ-115` et les specs.
- **Une seule source de vérité pour la référence et la date** : elles sont dans
  la table appliquée, ce qui garantit `SPEC-CALC-08` AC-4 sans écart possible
  avec un document tenu à part.
- **Une bibliothèque générique (C) n'apporte rien** pour quelques grilles et
  complique la preuve de reproductibilité.
- **Module dans le workspace backend plutôt que quatrième paquet séparé.**
  Choix de simplicité pour un délai court (09/12/2026) : les moteurs logent
  dans le module dédié `server/src/domain/` du workspace serveur déjà structuré
  par `ADR-001` (`SPEC-ARCH-01`, `SPEC-ARCH-02`), sans ajouter un quatrième
  workspace. La pureté d'imports, d'horloge et d'aléatoire est garantie par les
  règles ESLint d'`ADR-012` (point 6), complétées par les tests et la revue de
  code.

## Conséquences acceptées

- **Pureté encadrée par ESLint et revue humaine.** Les interdictions d'imports
  (base, réseau, système de fichiers, horloge, IA) et de `Math.random()` dans
  `server/src/domain/` sont vérifiées techniquement par les règles ESLint
  d'`ADR-012` (point 6) ; la revue humaine et les tests sur contexte complet
  (`ADR-011`) restent garants de l'immutabilité des entrées (`SPEC-ARCH-08`
  AC-2) et des éventuelles dérogations (`ADR-012` point 8).
- **Format de table et évaluateur à concevoir** avant les moteurs, et à étendre
  si une règle ne s'y exprime pas ; une règle qui reste une formule (par exemple
  la correction du temps par le dénivelé) est une fonction pure dont les
  coefficients sont dans une table.
- **Évolution d'une règle = nouvelle version** du fichier, validation client
  datée, revue et redémarrage. Le client ne peut pas ajuster lui-même une règle
  validée.
- **Deux origines pour les critères** : les critères des sentiers pilotes
  arrivent par l'import des référentiels (`ADR-007`), les grilles par les
  fichiers de règles. Même format, mais deux circuits de mise à jour.
- **Trace à produire par chaque moteur**, ce qui alourdit un peu les sorties ;
  c'est elle qui permet d'expliquer sans recalculer (`ADR-009`).
- **Contexte à construire par le backend** : la lecture de la base, du cache et
  des paramètres se fait avant l'appel aux moteurs, jamais pendant.
- **Paliers de VMA et valeurs par défaut : validés à la recette, mais
  réglables par l'administrateur.** `SPEC-CALC-08` (AC-4) demande une date de
  validation client pour chaque règle du domaine, paliers compris ; `REQ-115`
  et `ADR-003` les rendent modifiables à l'écran. La date de validation porte
  sur les valeurs initiales (seed d'`ADR-003`) ; toute modification ultérieure
  est tracée par l'historique des paramètres d'`ADR-003` (auteur, date,
  motif), sans nouvelle validation client.
- **Points laissés ouverts par les specs, non tranchés ici** (renvoyés à la
  recette client `CR-001/§6` et aux tables/paramètres `ADR-003` une fois arrêtés) :
  - `CALC` & `TRAIL` : formules exactes, références publiques `R-05` et loi de
    chaleur continue vs par tranches (`SPEC-CALC-01`, `03`, `06`), affectation
    des paliers intermédiaires (`SPEC-CALC-01` AC-5), contenu chiffré des grilles
    d'équipement (`REQ-012`) et de verdict (`R-19`), libellé exact `R-09`
    (`SPEC-CALC-05`), consolidation `tdd/docs/regles-calcul.md` (`SPEC-TRAIL-05`
    AC-10) et confirmation de recette sur les critères à zone disparue ;
  - `PECHE` & `COMP` : barème et seuil « défavorable » de la pêche
    (`SPEC-PECHE-02`), pondération de la distance (`REQ-025`, `SPEC-PECHE-01`)
    et du `temps disponible` (`SPEC-COMP-01`), critère/rayon chiffré de
    « proches du point de départ » (`SPEC-COMP-01`, à paramétrer dans
    `ADR-003` le cas échéant), formule et forme du score comparatif
    (`SPEC-COMP-01`), verdict d'un sentier du panel évalué par le comparateur
    sans itinéraire construit (`SPEC-COMP-02`), définition de la vigilance
    majeure et du secteur (`SPEC-CALC-06`), ainsi que la confirmation en
    recette des décisions du 30/11/2026 (calage par défaut du créneau,
    exclusion provisoire des critères indisponibles, maintien sous `R-19`, cas
    vides, agrégation `« à risque »` ≥ `« défavorable »` dans `SPEC-COMP-02`)
    et de celle du 01/12/2026 (indisponibilité partielle sans double
    défavorable, `SPEC-COMP-02` cas limite 8).
  Ces choix seront exprimés dans les tables de règles (et paramètres `ADR-003`
  pour le rayon ou les pondérations numériques) une fois tranchés et validés ;
  l'architecture reste agnostique et ne les présume pas.

## Ce qui nous ferait revenir dessus

- Une importation de la base, du système de fichiers, de l'horloge ou de l'IA
  contourne les règles ESLint d'`ADR-012` (point 6) ou ces règles s'avèrent
  insuffisantes : on sort le module en paquet séparé.
- Plusieurs règles validées à la recette ne s'expriment pas dans le format de
  table : on revient à des fonctions codées pour ces règles (option B), en
  gardant les tables pour les grilles.
- Le client demande à ajuster lui-même des seuils de règles validées : on étudie
  le passage de ces seuils en paramètres (`ADR-003`), avec une trace de
  validation, plutôt qu'une modification libre des tables (M2).
- Les jeux de référence échouent de façon intermittente (ordre, flottants,
  fuseau) : on revoit la représentation des valeurs (entiers en unités fines)
  et la construction du contexte.
