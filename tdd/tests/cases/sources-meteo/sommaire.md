# Sommaire des cas de test — Sources externes, météo et fraîcheur

**Domaine :** `METEO`
**Spécifications couvertes :**
- [`SPEC-METEO-01`](../../../specs/sources-meteo.md#spec-meteo-01--catalogue-des-sources-de-données) — Catalogue des sources de données (`REQ-102`, `REQ-113`, `REQ-024` en partie, contraintes 2 à 4 ; appui `REQ-021`, `R-07`, `R-08`, `R-10`, `R-19`) : 9 cas, `01` à `06` et `35` à `37`
- [`SPEC-METEO-02`](../../../specs/sources-meteo.md#spec-meteo-02--découpage-géographique-météo) — Découpage géographique météo (`REQ-108`, `R-03`, contraintes 4 et 7 ; appui `REQ-103`, `R-07`, `R-10`, `R-19`) : 7 cas, `07` à `10`, `33`, `38` et `39`
- [`SPEC-METEO-03`](../../../specs/sources-meteo.md#spec-meteo-03--prévisions-sur-3-jours) — Prévisions sur 3 jours (`REQ-031`, `R-18` ; appui `REQ-103`, `REQ-104`, `R-07`) : 6 cas, `11` à `15` et `40`
- [`SPEC-METEO-04`](../../../specs/sources-meteo.md#spec-meteo-04--météo-à-lheure-de-passage) — Météo à l'heure de passage (`REQ-007`, `REQ-002` en partie, `R-03`, `R-18` ; appui `REQ-103`, `REQ-104`, `R-07`, contrainte 7) : 6 cas, `16` à `18`, `32`, `34` et `41`
- [`SPEC-METEO-05`](../../../specs/sources-meteo.md#spec-meteo-05--historique-interne-des-pluies-récentes) — Historique interne des pluies récentes (`R-10`, `R-07`, `REQ-103` ; appui `REQ-024`, `REQ-029`) : 7 cas, `19` à `24` et `42`
- [`SPEC-METEO-06`](../../../specs/sources-meteo.md#spec-meteo-06--fraîcheur-et-indisponibilité-des-données) — Fraîcheur et indisponibilité des données (`REQ-103`, `REQ-104`, `REQ-115` en partie, `R-07` ; appui `REQ-014`, `REQ-021`, `R-08`, `R-10`, `R-19`) : 11 cas, `25` à `31` et `43` à `46`

**Total :** 34 critères d'acceptation et 46 cas. Les cas `01` à `34` couvrent chacun un critère, avec la numérotation de la spec. Les cas `35` à `46` ont été ajoutés le 01/12/2026 (`P-14`) : ils couvrent des comportements sans critère propre, la partie affichée à l'écran ou une autre partie technique d'un critère. La spec n'est pas modifiée ; chaque cas ajouté cite un critère, un cas limite ou une partie de la spec.

**Avancement :** 46 fiches rédigées sur 46, à relire par l'équipe. `P-1` à `P-21` sont tranchés, mais restent à valider par l'équipe, et par le client ou à la recette quand c'est indiqué.

---

## Cas de test

« Équipe » signale un comportement que la spec présente comme une décision, une hypothèse ou un choix technique de l'équipe, hors lettre du CDC. Les exigences citées à côté sont alors des appuis. « `P-n` » renvoie à une décision du 01/12/2026, expliquée plus bas.

| numéro | testfile | description rapide | clause / exigence spec liée |
|---|---|---|---|
| 01 | CASE-METEO-01.md | Chaque source utilisée couvre La Réunion et a une fiche complète dans le catalogue | `SPEC-METEO-01`, `AC-1`, cas limites 4 et 6, `REQ-113`, contrainte 4 ; `P-3`, `P-15` |
| 02 | CASE-METEO-02.md | Aucune source payante dans le catalogue | `SPEC-METEO-01`, `AC-2`, cas limites 1 et 5, `REQ-102`, contrainte 2 ; `P-3` |
| 03 | CASE-METEO-03.md | Appels estimés strictement sous chaque quota ; estimation refaite quand le découpage change | `SPEC-METEO-01`, `AC-3`, `REQ-102`, `REQ-113`, contrainte 3 ; `P-4`, `P-15` |
| 04 | CASE-METEO-04.md | Sans source gratuite : critère de pêche retiré et signalé, état saisi par l'administrateur, ou prévision et vigilance indisponibles | `SPEC-METEO-01`, `AC-4`, cas limites 1 et 6, `REQ-024`, `REQ-021`, `REQ-103`, `R-07`, `R-08` |
| 05 | CASE-METEO-05.md | Une donnée n'est pas redemandée avant sa prochaine mise à jour prévue | `SPEC-METEO-01`, `AC-5`, cas limite 3, `REQ-102`, contrainte 3 ; équipe ; `P-5`, `P-17` |
| 06 | CASE-METEO-06.md | Chaque critère de pêche a une source, une méthode documentée ou la mention « sans source » ; les autres sources utilisées sont aussi au catalogue | `SPEC-METEO-01`, `AC-6`, `REQ-024`, `REQ-113`, `R-10` ; équipe pour le solunaire ; `P-3` |
| 07 | CASE-METEO-07.md | Chaque point d'un tracé a au plus une zone, même sur une limite d'altitude ou une frontière | `SPEC-METEO-02`, `AC-1`, cas limite 1, `REQ-108`, `R-03` ; équipe pour les limites |
| 08 | CASE-METEO-08.md | Découpage modifié, puis redémarrage : nouveau rattachement, sans modifier l'application | `SPEC-METEO-02`, `AC-2`, `REQ-108`, contrainte 7 ; `P-13` |
| 09 | CASE-METEO-09.md | Zones qui se chevauchent détectées et nommées ; limites communes acceptées | `SPEC-METEO-02`, `AC-3`, cas limite 3, `REQ-108`, `R-03` ; équipe |
| 10 | CASE-METEO-10.md | Point de sentier ou spot sans zone : météo indisponible, jamais celle d'une zone voisine | `SPEC-METEO-02`, `AC-4`, cas limite 2, `REQ-103`, `R-07` |
| 11 | CASE-METEO-11.md | Prévisions des 3 jours, heure par heure et par jour, en heure de La Réunion | `SPEC-METEO-03`, `AC-1`, `REQ-031`, `R-18` ; équipe pour le contenu de la synthèse ; `P-8` |
| 12 | CASE-METEO-12.md | Prévisions de chaque zone d'un itinéraire et de la zone d'un spot, avec leur date | `SPEC-METEO-03`, `AC-2`, `REQ-031`, `REQ-104` |
| 13 | CASE-METEO-13.md | Heure non couverte ou valeur manquante : indisponible, jamais calculée ; synthèse du jour partielle | `SPEC-METEO-03`, `AC-3`, cas limite 1, `SPEC-METEO-06` (cas limite 3), `REQ-103`, `R-07` ; `P-8` |
| 14 | CASE-METEO-14.md | Heures passées du jour absentes de la vue horaire ; heure en cours gardée | `SPEC-METEO-03`, `AC-4`, cas limite 2, `REQ-031` ; équipe ; `P-7`, `P-8` |
| 15 | CASE-METEO-15.md | Après minuit à La Réunion, « aujourd'hui » désigne le nouveau jour au rechargement | `SPEC-METEO-03`, `AC-5`, cas limite 4, `REQ-031`, `R-18` |
| 16 | CASE-METEO-16.md | Prévision de la bonne zone pour l'heure du passage, y compris après minuit | `SPEC-METEO-04`, `AC-1`, cas limites 1, 2 et 5, `REQ-007`, `REQ-104`, `R-03` ; équipe pour l'heure commencée |
| 17 | CASE-METEO-17.md | Aller-retour : une prévision distincte et datée pour chaque passage | `SPEC-METEO-04`, `AC-2`, `REQ-002`, `REQ-007`, `REQ-104`, `R-03` |
| 18 | CASE-METEO-18.md | Passage hors de la période couverte : météo indisponible et signalée | `SPEC-METEO-04`, `AC-3`, cas limites 2 et 3, `REQ-103`, `R-07` |
| 19 | CASE-METEO-19.md | Pluies reçues conservées par zone et par heure | `SPEC-METEO-05`, `AC-1`, `R-10` |
| 20 | CASE-METEO-20.md | Cumul exact sur toute la période demandée, sans l'heure en cours ni une autre zone | `SPEC-METEO-05`, `AC-2`, `R-10` ; `P-10` |
| 21 | CASE-METEO-21.md | Heure manquante ou prévision trop ancienne : cumul indisponible, sans estimation | `SPEC-METEO-05`, `AC-3`, cas limite 1, `REQ-103`, `R-07`, `R-10` ; `P-10`, `P-12` |
| 22 | CASE-METEO-22.md | Aucune réponse destinée aux écrans ne contient l'historique des pluies | `SPEC-METEO-05`, `AC-4`, `R-10` |
| 23 | CASE-METEO-23.md | Historique trop court : cumul indisponible ; pour une même heure, seule la donnée la plus récente est gardée | `SPEC-METEO-05`, `AC-5`, cas limites 2 et 3, `R-07`, `R-10` ; `P-11` |
| 24 | CASE-METEO-24.md | Pluies plus anciennes que la durée de conservation supprimées, les autres gardées ; durée trop courte refusée | `SPEC-METEO-05`, `AC-6`, cas limite 4, `R-10` ; `P-20`, `P-21` |
| 25 | CASE-METEO-25.md | Date de mise à jour jointe à chaque information externe ; aucune date inventée si rien n'a été reçu | `SPEC-METEO-06`, `AC-1`, cas limite 10, `REQ-104`, `R-07` ; équipe pour les vigilances et les points d'eau |
| 26 | CASE-METEO-26.md | Donnée gardée jusqu'à l'âge maximal inclus, puis remplacée par un message pour l'élément concerné | `SPEC-METEO-06`, `AC-2`, cas limite 1, `REQ-103`, `REQ-104`, `R-07` ; équipe pour la limite incluse |
| 27 | CASE-METEO-27.md | Chaque source du registre coupée, puis périmée : message explicite et aucune valeur inventée | `SPEC-METEO-06`, `AC-3`, cas limites 8 et 10, `REQ-103`, `R-07` ; `P-1`, `P-16` |
| 28 | CASE-METEO-28.md | Une zone ou une source indisponible n'empêche pas d'utiliser les autres | `SPEC-METEO-06`, `AC-4`, cas limite 2, `REQ-103`, `R-07` |
| 29 | CASE-METEO-29.md | Âge maximal modifié : effet dès la lecture suivante, sans modifier l'application | `SPEC-METEO-06`, `AC-5`, cas limite 4, `REQ-115`, `R-07` |
| 30 | CASE-METEO-30.md | Chaque message d'indisponibilité nomme l'élément concerné, sans « ce secteur » ni « cette zone » | `SPEC-METEO-06`, `AC-6`, `SPEC-METEO-02` (cas limite 2), `REQ-103`, `R-07` ; équipe |
| 31 | CASE-METEO-31.md | Source en panne et absence de connexion : deux affichages différents | `SPEC-METEO-06`, `AC-7`, cas limites 7 et 8, `REQ-103`, `REQ-109` |
| 32 | CASE-METEO-32.md | Départ déjà passé : dernière prévision à jour gardée sur le tronçon, absente de la vue horaire | `SPEC-METEO-04`, `AC-4`, cas limite 4, `REQ-103`, `REQ-104`, `R-07` ; équipe |
| 33 | CASE-METEO-33.md | Zone retirée ou renommée : tous les spots et critères concernés sont listés (démarrage non bloqué : `CASE-ARCH-18`) | `SPEC-METEO-02`, `AC-5`, cas limite 4 ; équipe |
| 34 | CASE-METEO-34.md | Plusieurs heures dans une même zone : une prévision par heure parcourue | `SPEC-METEO-04`, `AC-5`, cas limite 6, `REQ-007`, `R-03` ; équipe ; `P-9` |
| 35 | CASE-METEO-35.md | Plafond atteint ou refus de la source : aucun appel jusqu'au renouvellement, puis reprise ; les données vieillissent normalement | `SPEC-METEO-01`, cas limite 2, `REQ-102`, `REQ-103`, contrainte 3 ; `P-1`, `P-4`, `P-16`, `P-18`, `P-19` |
| 36 | CASE-METEO-36.md | Mentions exigées par les sources affichées dans l'application | `SPEC-METEO-01`, cas limite 4, `REQ-113` |
| 37 | CASE-METEO-37.md | Lune, lever et coucher du soleil calculés localement, sans appel, toujours avec le même résultat | `SPEC-METEO-01`, portée et `AC-6`, `REQ-024`, `REQ-107`, `REQ-113` ; équipe |
| 38 | CASE-METEO-38.md | Spot rattaché par sa position précise, même sur une frontière, sans utiliser son secteur de pluie | `SPEC-METEO-02`, `AC-1`, `REQ-032`, `REQ-108` ; équipe ; `P-6` |
| 39 | CASE-METEO-39.md | Tronçon coupé à chaque changement de zone, y compris à une limite d'altitude | `SPEC-METEO-02`, cas limite 5, `REQ-108`, `R-03` |
| 40 | CASE-METEO-40.md | Écran des prévisions : 3 jours, vues par heure et par jour, dates, heures indisponibles et synthèse partielle | `SPEC-METEO-03`, `AC-1`, `AC-3`, cas limite 1, `REQ-031`, `REQ-104`, `R-07` ; `P-8` |
| 41 | CASE-METEO-41.md | Écran de l'itinéraire : météo datée de chaque passage et de chaque heure, ou message d'indisponibilité | `SPEC-METEO-04`, `AC-1` à `AC-3` et `AC-5`, cas limites 3, 5 et 6, `REQ-002`, `REQ-007`, `REQ-104`, `R-07` |
| 42 | CASE-METEO-42.md | Zone retirée : son historique des pluies n'est plus complété ni utilisé | `SPEC-METEO-05`, cas limite 5, `R-10` ; `P-13` |
| 43 | CASE-METEO-43.md | Dates et messages d'indisponibilité affichés avec le bon élément | `SPEC-METEO-06`, `AC-1`, `AC-2`, `AC-4`, `AC-6`, cas limites 2, 5, 6 et 10, `REQ-103`, `REQ-104`, `R-07` ; équipe ; `P-1`, `P-16` |
| 44 | CASE-METEO-44.md | Réponse sans date de mise à jour, pour chaque connecteur : date de réception utilisée et présentée comme telle | `SPEC-METEO-06`, cas limite 6, `REQ-104`, `REQ-113` ; équipe |
| 45 | CASE-METEO-45.md | Réponse normale, erreur, délai dépassé, réponse illisible ou quota refusé : chaque connecteur donne le bon résultat, sans valeur inventée | `SPEC-METEO-06`, `AC-3`, cas limite 8, `REQ-103`, `R-07` ; `P-18` |
| 46 | CASE-METEO-46.md | Vigilances en panne ou plafond atteint : absence de vigilance jamais confirmée, vigilance majeure encore à jour gardée | `SPEC-METEO-06`, cas limite 5, `REQ-103`, `R-07`, `R-19` ; équipe ; `P-2`, `P-16`, `P-18` |

---

## Niveaux de test prévus

Chaque cas est testé au niveau le plus bas qui peut le faire échouer (`ADR-011`, point 1).

| Niveau | Nombre | Cas | Emplacement |
|---|---:|---|---|
| Unitaire | 19 | `01` à `03`, `06`, `07`, `09` à `11`, `13`, `14`, `16` à `18`, `20`, `21`, `33`, `34`, `37`, `39` | `server/tests/tests-unitaires/meteo/` |
| Intégration | 22 | `04`, `05`, `08`, `12`, `15`, `19`, `22` à `30`, `32`, `35`, `38`, `42`, `44` à `46` | `server/tests/tests-integration/meteo/` |
| Composant | 5 | `31`, `36`, `40`, `41`, `43` | `web/tests/tests-composants/meteo/` |
| Bout en bout | 0 | Absence de connexion et panne d'une source dans un vrai navigateur : déjà couvertes par `CASE-ARCH-21` | `e2e/tests/arch/` |

Les cas `01`, `02` et `06` contrôlent le catalogue et sa documentation. `32` est un test d'intégration, car une collecte peut effacer de la base les prévisions des heures passées. Il appelle directement les services. Les cas `44` et `45` utilisent le vrai code des connecteurs, avec des réponses simulées par `msw`. Ensemble, ils couvrent les six situations demandées pour chaque connecteur (`ADR-011`, point 8) : `44` pour la réponse sans date, `45` pour les cinq autres. Aucun test n'appelle une vraie source.

L'`ADR-006` et l'`ADR-011` (point 1) demandent aussi de vérifier la mention d'Open-Meteo avec Playwright, mais aucun cas bout en bout ne le fait. `36` la vérifie au niveau composant, le plus bas qui puisse échouer. L'écart est noté dans les désaccords.

---

## Contrôle de couverture

Chaque scénario nominal et chaque cas limite de la spec est rattaché ci-dessous. Les rattachements que la spec n'écrit pas elle-même restent à relire par l'équipe. L'accès refusé sans compte (`R-16`) est couvert par `CASE-AUTH-11` (serveur) et `CASE-AUTH-74` (interface).

### Scénarios nominaux (14)

| Spec | Scénario | Couvert par |
|---|---|---|
| `SPEC-METEO-01` | Source documentée | `01` (fiche), `02` (coût nul) |
| `SPEC-METEO-01` | Usage sous les quotas | `03` |
| `SPEC-METEO-01` | Critère de pêche sans source gratuite | `04`, `06` ; effet sur le classement → `CASE-PECHE-02` |
| `SPEC-METEO-02` | Attribution d'une zone selon l'altitude | `07` |
| `SPEC-METEO-02` | Modification du découpage au déploiement | `08` ; mécanisme de paramétrage → `CASE-ARCH-16` |
| `SPEC-METEO-03` | Prévisions d'un spot | `12` ; page du spot → `CASE-PECHE-03` |
| `SPEC-METEO-03` | Prévisions d'un itinéraire | `11` (3 jours), `12` (zones et dates) ; écran → `40` |
| `SPEC-METEO-04` | Météo d'un tronçon à l'heure de passage | `16` ; écran → `41` |
| `SPEC-METEO-04` | Aller-retour | `17` ; écran → `41` |
| `SPEC-METEO-05` | Cumul de pluie sur 24 heures | `20` ; aucun affichage de l'historique → `22` |
| `SPEC-METEO-05` | Constitution de l'historique | `19` |
| `SPEC-METEO-06` | Donnée à jour | `25`, `26` ; écran → `43` |
| `SPEC-METEO-06` | Donnée périmée | `26` ; nom de la zone → `30` ; écran → `43` |
| `SPEC-METEO-06` | Source indisponible | `27` (message), `25` (date), `28` (autres données) ; donnée encore à jour → `P-1` ; début et fin de la panne → `P-16` |

### Cas limites (36)

| Spec | Cas limite | Situation | Couvert par |
|---|---|---|---|
| `SPEC-METEO-01` | 1 | Seule une source payante existe | `02` (source refusée), `04` (suites) |
| `SPEC-METEO-01` | 2 | Quota atteint en cours de journée | `35`, y compris les messages (`P-16`) et un refus de la source (`P-18`, `P-19`) ; plafond et redémarrage → `CASE-ARCH-19`, `CASE-ARCH-37` |
| `SPEC-METEO-01` | 3 | Mise à jour toutes les 3 heures | `05`, y compris un nouvel essai après un échec (`P-5`) ; ou une ancienne donnée (`P-17`) |
| `SPEC-METEO-01` | 4 | Conditions d'utilisation contraignantes | `36` (mentions), `01` (conditions dans la fiche) ; compatibilité avec l'usage prévu → revue du catalogue, sans CASE |
| `SPEC-METEO-01` | 5 | Conditions modifiées après le choix de la source | `02` si la source devient payante ; mise à jour de la fiche → revue du catalogue, sans CASE |
| `SPEC-METEO-01` | 6 | Source qui ne couvre pas La Réunion | `01` (refus), `04` (suites) |
| `SPEC-METEO-02` | 1 | Point sur une limite d'altitude | `07` |
| `SPEC-METEO-02` | 2 | Point sans zone | `10` (météo), `30` (message) |
| `SPEC-METEO-02` | 3 | Zones qui se chevauchent | `09` (détection) ; refus au démarrage → `CASE-ARCH-17` |
| `SPEC-METEO-02` | 4 | Zone encore désignée, mais retirée ou renommée | `33` (liste) ; démarrage → `CASE-ARCH-18` ; effet sur un spot → `CASE-REF-09` ; effet sur un critère → `CASE-REF-29` |
| `SPEC-METEO-02` | 5 | Tronçon dans plusieurs zones | `39` |
| `SPEC-METEO-03` | 1 | Surlendemain incomplet | `13` ; écran → `40` |
| `SPEC-METEO-03` | 2 | Consultation tard le soir | `14` |
| `SPEC-METEO-03` | 3 | Donnée marine sans source gratuite | Autre domaine : `CASE-PECHE-03` |
| `SPEC-METEO-03` | 4 | Changement de jour pendant la consultation | `15` |
| `SPEC-METEO-04` | 1 | Passage entre deux heures | `16` ; passage qui finit à une heure exacte → `P-9` |
| `SPEC-METEO-04` | 2 | Passage après minuit | `16` (heure couverte), `18` (heure non couverte) |
| `SPEC-METEO-04` | 3 | Passage hors de la période couverte | `18` ; écran → `41` |
| `SPEC-METEO-04` | 4 | Départ déjà passé | `32` ; refus d'une heure modifiée déjà passée → `CASE-TRAIL-04` |
| `SPEC-METEO-04` | 5 | Tronçon sans zone | `16` (météo du passage), `10` (aucune zone voisine), `30` (message) ; écran → `41` |
| `SPEC-METEO-04` | 6 | Plusieurs heures dans une même zone | `34` ; écran → `41` |
| `SPEC-METEO-05` | 1 | Heure manquante dans l'historique | `21` |
| `SPEC-METEO-05` | 2 | Historique trop court après la mise en service | `23` |
| `SPEC-METEO-05` | 3 | Même heure reçue plusieurs fois | `23`, y compris le sens de « plus récente » (`P-11`) |
| `SPEC-METEO-05` | 4 | Données au-delà de la durée de conservation | `24` ; y compris la limite exacte (`P-20`) et une durée trop courte (`P-21`) |
| `SPEC-METEO-05` | 5 | Zone retirée du découpage | `42` ; zone gardée mais modifiée → `P-13` |
| `SPEC-METEO-06` | 1 | Donnée exactement à l'âge maximal | `26` |
| `SPEC-METEO-06` | 2 | Une seule zone périmée | `28` ; écran → `43` |
| `SPEC-METEO-06` | 3 | Valeur manquante dans une donnée à jour | `13` ; écran → `40` |
| `SPEC-METEO-06` | 4 | Âge maximal modifié | `29` |
| `SPEC-METEO-06` | 5 | Source des vigilances indisponible | `46` ; verdict → `CASE-CALC-25` ; spots → `CASE-PECHE-02` ; écran → `43` |
| `SPEC-METEO-06` | 6 | Source sans date de mise à jour | `44` ; écran → `43` |
| `SPEC-METEO-06` | 7 | Utilisateur sans connexion | `31` ; vrai navigateur → `CASE-ARCH-21` |
| `SPEC-METEO-06` | 8 | Utilisateur connecté, source en panne | `27` (serveur), `31` (écran), `45` (connecteurs) |
| `SPEC-METEO-06` | 9 | Forçage pendant une panne de la source d'état | Autres domaines : `CASE-TRAIL-21` ; fin ou retrait du forçage → `CASE-REF-36` ; sentier fermé sans forçage → `P-17` de `TRAIL` |
| `SPEC-METEO-06` | 10 | Source indisponible, sans donnée antérieure | `25` (date), `27` (message) ; état d'un sentier → `CASE-TRAIL-21` ; écran → `43` |

### Éléments nommés dans les messages (`SPEC-METEO-06`)

`30` vérifie le nom donné par le serveur pour les cinq lignes du tableau de la spec. Les autres cas cités couvrent les situations elles-mêmes. Par exception, le comparateur nomme seulement la zone, même pour les données marines (`SPEC-COMP-01`, `AC-5`, `CASE-COMP-01`).

| Type de donnée | Élément nommé | Autres cas |
|---|---|---|
| Prévisions, vigilances | Zone, avec les tronçons ou le spot concernés | `28`, `46` |
| Point sans zone | Sentier et portion, ou spot, « hors des zones météo couvertes » | `10` |
| Données marines | Spot | `27`, `CASE-REF-35` |
| État d'un sentier | Sentier | `CASE-TRAIL-21` |
| Points d'eau, si leur source est externe | Sentier ou parcours | `CASE-CALC-38` |

Les pluies récentes n'ont pas de message propre. `21` vérifie que leur cumul est indisponible, `CASE-PECHE-02` l'effet sur la clarté de l'eau et `CASE-CALC-27` l'effet sur le verdict.

### Décisions du 01/12/2026

Les points `P-1` à `P-21` ont été tranchés le 01/12/2026. **Ces décisions restent à valider par l'équipe**, et aussi par le client ou à la recette quand c'est indiqué. Les specs et les ADR n'ont pas été modifiés. Les numéros sont propres à ce sommaire et ne correspondent pas à ceux des autres domaines.

| Point | Sujet | Décision | Cas concernés |
|---|---|---|---|
| `P-1` | Source de prévisions ou de données marines en panne, mais dernière donnée encore à jour. L'`ADR-011` (point 11) demande de n'afficher aucune valeur. L'`ADR-005` (point 5) et le diagramme de collecte utilisent la donnée jusqu'à l'âge maximal. La spec ne parle pas de l'âge dans ce cas. Son scénario « Source indisponible » annonce toutefois des données non disponibles et n'indique que la date de la dernière mise à jour | Garder la donnée avec sa date et signaler la panne. Après l'âge maximal, afficher seulement le message et la dernière date. Un seul échec de collecte ne supprime donc pas toute la météo. Ce choix ne concerne ni les vigilances (`P-2`) ni l'état des sentiers (`TRAIL`). La valeur gardée a bien été reçue : elle n'est pas inventée (`R-07`, `REQ-103`). Ce choix s'écarte de l'`ADR-011` et de la lecture directe de ce scénario : **à valider par l'équipe et le client** | `27`, `35`, `43` |
| `P-2` | Vigilances en panne, mais dernière donnée encore à jour. La spec interdit de confirmer l'absence de vigilance. L'`ADR-005` (point 5) et le diagramme de collecte gardent toute donnée jusqu'à l'âge maximal | Garder une vigilance majeure jusqu'à l'âge maximal, avec sa date et un message sur la panne. Si la dernière donnée n'indique pas de vigilance majeure, ne plus confirmer son absence dès la panne. C'est le même principe de prudence que `P-17` de `TRAIL`. **Conséquence :** selon `SPEC-CALC-06` (cas limite 9), aucun verdict n'est « favorable » pendant la panne. Avec `P-16`, un seul échec suffit, jusqu'au prochain essai réussi (un essai toutes les 15 minutes par défaut). Or l'`ADR-005` s'attend à ce que cette source soit plus souvent indisponible que les autres. `CASE-CALC-25` ne teste que des vigilances absentes ou périmées : il faudra y ajouter une panne avec une donnée encore à jour. **À valider par l'équipe et le client** | `46` |
| `P-3` | `tdd/docs/catalogue-sources.md` n'existe pas encore. Les tests `01`, `02` et `06` échoueraient et bloqueraient les fusions (`ADR-011`, point 22) | Marquer comme `todo` seulement les contrôles du document réel, jusqu'à sa rédaction. Les autres contrôles, sur de petits catalogues de test, sont actifs tout de suite. La revue avec le client (`REQ-113`) reste une étape séparée | `01`, `02`, `06` |
| `P-4` | Open-Meteo Forecast et Marine sont deux sources, avec un compteur chacune. L'`ADR-005` additionne pourtant leurs appels pour les comparer à un même quota de 10 000 appels par jour. Deux compteurs séparés pourraient dépasser ce quota ensemble | Si deux sources partagent un quota, additionner leurs appels dans l'estimation **et** dans le contrôle avant chaque appel. Le partage réel du quota est à vérifier dans les conditions d'Open-Meteo et à indiquer dans le catalogue | `03`, `35` |
| `P-5` | La spec ne dit pas si l'on peut réessayer après un échec avant la mise à jour suivante | Oui, au prochain passage de la collecte, car la donnée attendue n'a pas été reçue. Chaque essai est compté dans le quota | `05` |
| `P-6` | Un spot n'a pas d'altitude, mais une zone peut dépendre de l'altitude | Utiliser 0 m, car le CDC situe la pêche sur le littoral. Mais `SPEC-REF-02` (cas limite 7) accepte un spot à l'intérieur de l'île. En altitude, ce spot pourrait recevoir la météo d'une autre zone. **À n'utiliser que si tous les spots chargés sont sur le littoral** ; sinon, il faudra fournir leur altitude | `38` |
| `P-7` | À 10h40, l'heure commencée à 10h00 est-elle « passée » ? | Non : elle reste affichée jusqu'à 10h59 et disparaît à 11h00. C'est compatible avec `CASE-PECHE-03` | `14` |
| `P-8` | Le contenu de la synthèse par jour n'est pas défini, ni l'utilisation des heures passées pour aujourd'hui | Température minimale et maximale, cumul de pluie, vent moyen et rafales maximaux. Pour aujourd'hui, utiliser seulement l'heure en cours et les suivantes, en l'indiquant. Cela évite de montrer un historique et ne rend pas la synthèse « partielle ». L'ensoleillement dépend de la source retenue. **À valider à la recette** | `11`, `13`, `14`, `40` |
| `P-9` | Un passage qui finit exactement à 10h00 utilise-t-il la prévision de 10h00 ? `CASE-TRAIL-45` laisse ce point ouvert | Non : la fin est exclue. Un passage de 09h20 à 10h00 utilise 09h00 ; s'il finit après 10h00, il utilise aussi 10h00 | `34` |
| `P-10` | « Les dernières 24 heures » ne précise pas si l'heure en cours compte | Utiliser les 24 dernières heures **terminées**. À 10h40, ce sont celles commencées entre 10h00 la veille et 09h00. La même règle s'applique aux autres durées. C'est compatible avec `CASE-CALC-26`, dont le calcul se fait à une heure exacte | `20`, `21` |
| `P-11` | Pour une même heure, « la donnée la plus récente » peut désigner la date du producteur ou celle de la réception. L'`ADR-002` demande « la plus récente », mais parle aussi, comme l'`ADR-005` (point 4), de la dernière prévision reçue. Une réponse ancienne reçue en retard pourrait donc remplacer une donnée plus récente | Comparer les dates de mise à jour. À date égale, garder la dernière reçue. Si la source ne fournit pas de date, utiliser la date de réception | `23` |
| `P-12` | L'historique utilise les prévisions reçues (`ADR-005`, point 4). Si la collecte s'arrête, les prévisions d'avant l'arrêt peuvent remplir les heures manquantes. Un cumul utilisé pour la sécurité semble alors complet. Pourtant, selon les conséquences de l'`ADR-005`, un arrêt de l'application crée des trous et rend les cumuls indisponibles | Une heure est valable si sa dernière prévision date de l'heure elle-même ou d'après, ou si elle a été mise à jour avant son début d'une durée au plus égale à l'âge maximal des prévisions. Sinon, elle compte comme manquante et rend le cumul indisponible. Le contrôle compare deux dates enregistrées : l'ancienneté du créneau ne compte pas. Un arrêt court peut donc ne créer aucun trou. **À valider par l'équipe et le client** | `21` |
| `P-13` | Si les limites d'une zone changent mais pas son identifiant, son historique mélange deux territoires | Donner un nouvel identifiant à toute zone dont l'emprise ou les altitudes changent. Son historique repart alors de zéro. Cette règle est à ajouter à la procédure de déploiement ; l'application ne la contrôle pas. `42` vérifie seulement une zone remplacée par une autre avec un nouvel identifiant, et `08` suit cette règle | `08`, `42` |
| `P-14` | 12 cas s'ajoutent aux 34 prévus par la spec | Les garder tous : 4 pour l'affichage (`36`, `40`, `41`, `43`) et 8 pour le serveur (`35`, `37` à `39`, `42`, `44` à `46`). `45` donne un CASE aux tests de connecteurs exigés par l'`ADR-011` (point 8), sinon ils ne seraient pas rattachés | `35` à `46` |
| `P-15` | `AC-3` compare les appels par jour au quota de chaque source. Or certaines limites portent sur une durée plus courte : pour Open-Meteo, l'`ADR-005` cite aussi 5 000 appels par heure et 600 par minute. Pour les vigilances, il ne cite aucun quota quotidien, seulement une limite usuelle de 60 appels par minute | Comparer l'estimation à **chaque** limite, dans sa propre unité. Pour les limites courtes, compter tous les appels d'une même collecte comme s'ils partaient ensemble. Avec l'exemple de l'`ADR-005` (40 zones, 30 spots), cela fait 70 appels à Open-Meteo, pour une limite de 600 par minute. Sans quota quotidien publié, le catalogue l'indique et l'équipe fixe un plafond. **Limites à vérifier dans les conditions des sources** | `01`, `03` |
| `P-16` | Aucun document ne dit quand une panne commence ou finit, ni si un quota atteint compte comme une panne. `P-1` et `P-2` en dépendent | Pour chaque source et chaque zone, spot ou territoire, la panne commence dès qu'un essai échoue (erreur, délai dépassé, réponse illisible ou refus de la source) et finit au premier essai réussi. Si l'application s'arrête d'elle-même à son plafond, ce n'est pas une panne : les données vieillissent normalement. Mais l'absence de vigilance n'est plus confirmée, comme dans `P-2`. Le résultat du dernier essai doit être enregistré avec sa date. **À valider avec `P-1` et `P-2`** | `27`, `35`, `43`, `46` |
| `P-17` | À l'heure de la mise à jour prévue, la source répond sans erreur, mais renvoie encore l'ancienne donnée. `P-5` ne parle que d'un échec | Réessayer au prochain passage de la collecte, comme dans `P-5`, car la nouvelle donnée n'a pas été reçue. Chaque essai est compté. Ce n'est pas une panne : la donnée garde sa date et vieillit normalement | `05` |
| `P-18` | La source refuse un appel pour quota avant que l'application atteigne son propre plafond. `SPEC-METEO-01` (cas limite 2) demande de ne plus l'appeler jusqu'au renouvellement, mais `P-5` permet de réessayer après un échec | Suivre la spec : `P-5` ne s'applique pas à un refus pour quota. Attendre l'heure de reprise indiquée par la source, sinon le lendemain à 00h00 (La Réunion). Le refus compte comme une panne (`P-16`). Si le quota est partagé (`P-4`), l'arrêt concerne toutes les sources qui le partagent | `35`, `45`, `46` |
| `P-19` | Après un refus pour quota (`P-18`), l'application arrête aussitôt les autres appels. `P-16` définit la panne pour chaque zone, spot ou territoire essayé. Elle ne dit rien de ceux qui ne l'ont pas encore été : le message dépendrait de l'ordre des appels | Un refus pour quota concerne toute la source. Considérer comme en panne toutes ses zones, tous ses spots et tous ses territoires, ainsi que ceux des sources qui partagent ce quota. Pour chaque élément, la panne finit à son premier essai réussi (`P-16`) | `35` |
| `P-20` | La spec ne dit pas si l'âge d'une pluie se compte depuis le début ou la fin de son heure. Avec une conservation et un cumul de 48 h, à 10h40, le cumul a besoin de l'heure commencée il y a 48 h 40. En comptant depuis son début, elle serait supprimée trop tôt | Compter l'âge depuis la **fin** de l'heure, comme pour les heures terminées (`P-10`). Une pluie est gardée si cet âge est inférieur ou égal à la durée de conservation. Dans l'exemple, il est de 47 h 40 : elle est gardée. Juste avant la fin de l'heure en cours, il reste inférieur à 48 h | `24` |
| `P-21` | La durée de conservation peut être plus courte que la période d'un cumul (48 h par défaut pour le verdict, autre durée possible pour un critère de sentier). Après chaque suppression, le cumul resterait alors indisponible. Aucun document ne prévoit de contrôle | Refuser un réglage où la durée de conservation est plus courte que la plus longue période utilisée (verdict, clarté ou critère d'un sentier), avec le motif. Faire ce contrôle quand l'un de ces réglages est modifié, au démarrage et à l'import des critères. **À valider par l'équipe**, car ce contrôle touche aussi `ARCH` et `REF` | `24` |

### Conventions pour les fiches

| Sujet | Convention |
|---|---|
| Données de test | Zones et prévisions fictives, calculables à la main. Les noms connus, comme « Cirque de Mafate », ne désignent pas les limites réelles |
| Catalogue des sources | Chaque fiche de source externe contient les champs vérifiés par `01` (producteur, données fournies, fréquence, quotas, conditions, mention à afficher, fiabilité, couverture) et par `02` (coût, durée de la gratuité, effet d'un dépassement, abonnement payant). Pour les besoins vérifiés par `06`, le catalogue indique une source, une méthode, « sans source » ou « aucune source externe ». Une valeur vide ou « à définir » est refusée. Le document réel devra suivre ce format |
| Dates et heures | Horloge injectée, heures de La Réunion (UTC+4) et tests exécutés en UTC. Une prévision horaire est valable de son heure de début incluse jusqu'à l'heure suivante, exclue |
| Altitudes | Limite basse incluse et limite haute exclue ; une limite absente signifie « sans limite » (`ADR-002`) |
| Frontière entre deux zones | Premier identifiant dans l'ordre alphabétique parmi les zones possibles à cette altitude (`SPEC-METEO-02`, `ADR-002`) |
| Âges maximaux, durées et quotas | Valeurs de test lues dans les paramètres ou la configuration, jamais écrites en dur dans le code. Une donnée exactement à l'âge maximal est encore à jour |
| Donnée périmée | Elle est reçue normalement, puis l'horloge avance. Le test ne change pas directement son statut (`ADR-011`, point 10) |
| Source en panne | Après une première réponse si le cas en a besoin, la source simulée renvoie une erreur. « En panne » et « périmée » sont deux situations distinctes |
| Jour du quota | Jour de La Réunion, comme les autres calculs. L'heure de renouvellement réelle est à vérifier dans les conditions de chaque source |
| Pluie récente | Prévisions conservées par l'application, et non mesures réelles (`ADR-005`, point 4) |
| Messages | Le test vérifie leur type, le nom de l'élément et la date éventuelle, sans comparer toute la phrase. Les termes interdits « ce secteur » et « cette zone » sont recherchés |

### Répartition des cas proches

| Cas | Recouvrement | Répartition |
|---|---|---|
| `01`, `02` et `06` | Catalogue des sources | `01` : fiche complète et couverture pour chaque source appelée par l'application. `02` : gratuité. `06` : critères de pêche, cotation et points d'eau |
| `02` et `CASE-ARCH-36` | Coût nul | `02` : sources de données. `CASE-ARCH-36` : dépendances, services et outils |
| `03`, `05`, `35`, `CASE-ARCH-19` et `CASE-ARCH-37` | Appels et quotas | `03` : estimation. `05` : fréquence des appels. `35` : arrêt et reprise, au plafond ou après un refus. `CASE-ARCH-19` : plafond configuré. `CASE-ARCH-37` : compteur gardé après un redémarrage |
| `01` et `36` | Mentions exigées | `01` : même mention dans la fiche et dans la configuration de l'application. `36` : affichage des mentions reçues du serveur |
| `37` et `CASE-CALC-04` | Coucher du soleil | `37` : calcul de l'heure. `CASE-CALC-04` : signalement d'une arrivée tardive, avec une heure fournie |
| `04`, `CASE-PECHE-02` et `CASE-PECHE-03` | Donnée sans source | `04` : suite selon le type de donnée. `CASE-PECHE-02` : classement. `CASE-PECHE-03` : page du spot |
| `07`, `10`, `38` et `39` | Rattachement à une zone | `07` : points d'un tracé. `10` : point ou spot sans zone. `38` : spots dans PostGIS. `39` : découpage d'un tronçon |
| `08` et `CASE-ARCH-16` | Découpage modifié | `08` : nouvelle zone attribuée. `CASE-ARCH-16` : mécanisme général de paramétrage |
| `09` et `CASE-ARCH-17` | Zones qui se chevauchent | `09` : toutes les combinaisons d'emprises et d'altitudes. `CASE-ARCH-17` : refus au démarrage |
| `33`, `CASE-ARCH-18`, `CASE-REF-09` et `CASE-REF-29` | Zone disparue | `33` : liste complète des références. `CASE-ARCH-18` : démarrage et journal. `CASE-REF-09` : clarté de l'eau du spot. `CASE-REF-29` : critère du sentier |
| `11` à `15` et `40` | Prévisions sur 3 jours | `11` : jours et synthèse. `12` : zones et dates. `13` : données manquantes. `14` : heures passées. `15` : changement de jour. `40` : écran |
| `12`, `14` et `CASE-PECHE-03` | Prévisions d'un spot | `12` : prévisions de sa zone. `14` : règle de l'heure en cours. `CASE-PECHE-03` : page complète du spot |
| `16` à `18`, `32`, `34` et `41` | Météo d'un passage | `16` : zone et heure. `17` : deux passages. `18` : heure non couverte. `32` : départ passé. `34` : plusieurs heures. `41` : écran |
| `16`, `17`, `34` et `CASE-TRAIL-45` | Zone et heure de passage | Cas `METEO` : prévision jointe au passage. `CASE-TRAIL-45` : évaluation d'une règle de sécurité avec cette prévision |
| `34` et `CASE-CALC-04` | Passage sur plusieurs heures | `34` : une prévision par heure parcourue. `CASE-CALC-04` : heures de début et de fin du passage |
| `19` à `24` et `42` | Historique des pluies | `19` : enregistrement. `20` : cumul complet. `21` : heure manquante ou trop ancienne. `22` : aucun affichage. `23` : début et remplacement. `24` : suppression. `42` : zone retirée |
| `20`, `21` et `CASE-CALC-26` | Pluie récente | Cas `METEO` : valeur du cumul, ou indisponibilité. `CASE-CALC-26` : utilisation dans le verdict |
| `22` et `CASE-CALC-26` | Historique non affiché | `22` : toutes les réponses destinées aux écrans. `CASE-CALC-26` : résultat du verdict |
| `25`, `26`, `27` et `28` | Fraîcheur et indisponibilité | `25` : dates. `26` : âge maximal. `27` : toutes les sources du registre, coupées puis périmées ; une source ajoutée sans scénario fait échouer le test (`ADR-011`, point 11). `28` : autres zones et sources toujours disponibles |
| `26` et `29` | Âge maximal | `26` : même valeur, horloge qui avance. `29` : valeur modifiée, même horloge |
| `30` et `43` | Nom de l'élément concerné | `30` : réponse du serveur. `43` : affichage |
| `25`, `43` et `44` | Dates | `25` : date fournie par la source. `44` : date de réception. `43` : affichage |
| `27` et `45` | Source en panne | `27` : effet d'une panne pour l'utilisateur. `45` : lecture d'une réponse ou d'un échec par chaque connecteur |
| `27`, `CASE-REF-34`, `CASE-REF-36` et `CASE-TRAIL-21` | État des sentiers pendant une panne | `27` : sources du registre ; l'état des sentiers n'a pas encore de source automatique (`ADR-005`). Les autres cas couvrent les trois situations demandées par l'`ADR-011` (point 11). `CASE-REF-34` : état jamais reçu ou périmé. `CASE-REF-36` : forçage. `CASE-TRAIL-21` : les trois, pendant une recherche |
| `44` et `45` | Réponses des connecteurs | `44` : réponse sans date. `45` : les cinq autres situations |
| `31` et `CASE-ARCH-21` | Panne ou absence de connexion | `31` : écran, avec le réseau simulé. `CASE-ARCH-21` : vrai navigateur |
| `24`, `CASE-ARCH-17` et `CASE-REF-21` | Réglages et critères refusés | `24` : durée de conservation plus courte que la période d'un cumul. `CASE-ARCH-17` : autres réglages invalides. `CASE-REF-21` : autres contrôles à l'import des critères |
| `27`, `28`, `30` et `CASE-COMP-01` | Pannes dans le comparateur | `27` : message et absence de valeur inventée. `28` : réponses hors comparateur. `30` : noms dans les autres réponses. `CASE-COMP-01` : calcul partiel et nom de la zone |
| `46`, `CASE-CALC-25`, `CASE-COMP-02`, `CASE-PECHE-02` et `CASE-TRAIL-58` | Vigilances | `46` : information disponible pendant une panne. `CASE-CALC-25` : verdict. `CASE-COMP-02` : comparateur. `CASE-PECHE-02` : spots. `CASE-TRAIL-58` : trajet conseillé |
| `25` à `28` et `CASE-REF-35` | Données marines indisponibles | Cas `METEO` : règles communes à toutes les sources. `CASE-REF-35` : données rattachées à chaque spot |

### Désaccords entre documents (à régler avant d'écrire les tests)

Relevés pendant la préparation du sommaire. Aucun document cité n'a été modifié.

| Sujet | Premier document | Second document |
|---|---|---|
| Sentier « fermé » et source d'état coupée | `CASE-TRAIL-21` et `P-17` de `TRAIL` : fermeture gardée tant que la donnée est à jour | `CASE-REF-34` : « inconnu » si la source est coupée, sans préciser l'âge de la donnée. **Les deux tests peuvent se contredire** |
| Donnée encore à jour pendant une panne | `ADR-005` (point 5) et `collecte-sources-externes.puml` : donnée utilisée jusqu'à l'âge maximal | `ADR-011` (point 11) : aucune valeur si la source est coupée. Scénario « Source indisponible » de `SPEC-METEO-06` : données non disponibles (`P-1`). Pour l'absence de vigilance, voir `P-2` |
| Panne enregistrée | `P-1`, `P-2` et `P-17` de `TRAIL` : il faut savoir si la source est en panne | Signatures (`SRV-DOM-011`) : fraîcheur calculée seulement avec l'âge. Diagramme de collecte : erreur seulement journalisée. **Il manque le résultat du dernier essai** (`P-16`) |
| Affichage pendant une panne | `P-1` : valeur encore à jour, avec sa date et un message sur la panne | `ECR-TRANS-05` : seulement le bandeau « indisponible », sans valeur. À compléter si `P-1` est retenu |
| Synthèse par jour | `P-8` : contenu de la synthèse, heure de début pour aujourd'hui et mention « partielle » si des données manquent | `ECR-TRAIL-03` et `ECR-PECHE-03` : choix « Par jour », sans montrer cette synthèse. Maquettes à compléter pour `40` |
| Itinéraire rouvert après son départ | `SPEC-METEO-04` (cas limite 4) et `SPEC-TRAIL-01` (cas limite 3) : itinéraire déjà préparé, consulté de nouveau dans la journée | Signatures : aucune route pour le rouvrir ou mettre sa météo à jour ; la recherche reste seulement dans la mémoire de la page, et une nouvelle recherche avec une heure modifiée déjà passée est refusée. `32` teste donc le service. **Le moyen de rouvrir l'itinéraire reste à choisir** |
| Date des pluies conservées | `P-12` : comparer la date de mise à jour et l'heure de chaque pluie | `SRV-DOM-012` : contrôle seulement des heures manquantes. **Le calcul a aussi besoin de la date de mise à jour de chaque pluie et de l'âge maximal** |
| Élément nommé pour les données marines | `SPEC-METEO-06` : le spot, dans tous les messages | `SPEC-COMP-01` (`AC-5`, v5) : la zone, sans nommer de spot, dans le comparateur. `30` laisse ce cas à `CASE-COMP-01`. **Exception à indiquer dans `SPEC-METEO-06` si les specs sont de nouveau modifiées** |
| Modification d'un âge maximal | `ADR-003` (option C) et `CASE-ARCH-16` : modification par l'administrateur, avec effet immédiat, comme dans `29` et `24` | `REQ-023` et `SPEC-ADMIN-01` : aucun écran de paramètres. **Si les réglages passent dans un fichier lu au démarrage, il faudra adapter `24` et `29`**, car `SPEC-METEO-06` demande un effet aux affichages suivants |
| Territoire des vigilances | `ADR-005` : toute La Réunion (`974`), avec une distinction entre terre et littoral si elle est fournie | `SPEC-CALC-06` : zone ou communes traversées ; `CASE-CALC-25` : communes ; `CASE-TRAIL-58` : trois zones météo. **Si la source ne donne qu'un niveau pour toute l'île, une vigilance limitée à une partie de l'île ne peut pas se produire.** L'`ADR-005` prévoit déjà d'adapter `SPEC-CALC-06` si ce niveau unique est confirmé à la revue `REQ-113` |
| Vent côtier d'un spot | `ADR-005` : prévisions de la zone, et non données marines | `SPEC-METEO-01`, `uml/domain/meteo.puml` et `signature-server-libs.md` (`SRV-LIB-020`) : vent dans les données marines |
| Donnée gardée pour une même heure | `SPEC-METEO-05` et contrainte d'unicité de l'`ADR-002` : la plus récente | `ADR-005` (point 4), repris par l'`ADR-002`, et diagramme de collecte : la dernière reçue (`P-11`) |
| Zone d'un spot | `ADR-002` et `ADR-007` (point 12) : requête PostGIS dans `libs/`, donc test d'intégration (`38`) | `SRV-DOM-010` : calcul dans `domain/` ; aucune signature de `libs/` ne cite cette requête. **Si le calcul va dans `domain/`, `38` devient un test unitaire** |
| Mention d'Open-Meteo | `ADR-006` et `ADR-011` (point 1) : affichage aussi vérifié avec Playwright ; `WEB-LAY-003` : mention dans le pied de page | Aucun cas bout en bout ne la vérifie et aucune maquette ne la montre. `36` la vérifie au niveau composant |
| Vigilances indisponibles | `CASE-TRAIL-58` renvoie à `CASE-CALC-27` | `CASE-CALC-27` renvoie à `CASE-CALC-25`, qui les teste. **Renvoi de `CASE-TRAIL-58` à corriger** |
| Quota d'Open-Meteo | `ADR-005` (point 6) : appels Forecast et Marine additionnés pour un même quota | `ADR-005` (point 5) et signatures (`SRV-TYP-006`, `SRV-LIB-014`) : un compteur par source ; rien n'indique qu'un quota est partagé (`P-4`) |
| Catalogue des sources | `REQ-113` et `SPEC-METEO-01` : avec la justification de fiabilité et, pour chaque source, la couverture de La Réunion | `signature-server-config.md` (`SRV-CFG-006`) : ces deux informations sont absentes. Elles sont prévues dans `catalogue-sources.md`, à créer |
| Estimation des appels | `SPEC-METEO-01` (`AC-3`), `ADR-005` (point 6) et `ADR-011` (point 11) : estimation refaite quand le découpage change | Aucune signature ne contient ce calcul, testé par `03`. **Son emplacement reste à choisir** |
| Position de la lune | `SPEC-METEO-01` : phases et position de la lune (décision du 26/11/2026) | `SRV-DOM-015` : phase de la lune, lever et coucher du soleil, mais pas la position de la lune, vérifiée par `37` |
| Cas rattachés aux signatures | Spec : `CASE-METEO-01` à `34` ; ce sommaire ajoute `35` à `46` | `signature.md` : `01..34`. Dans `signature-server-domain.md`, `33` est rattaché à `SRV-DOM-008` à `010`, mais pas à `SRV-DOM-018`, qui établit la liste |
| Dossier des cas | Convention du 30/11/2026 : nom de la spec (`sources-meteo/`) ; les tests automatisés restent dans `meteo/` | `ADR-011`, point 3 : code du domaine (`meteo/`) |
